import { patchState, signalStore, withHooks, withMethods, withState } from "@ngrx/signals";
import { ChatService } from "../service/chat.service";
import { effect, inject } from "@angular/core";
import { authStore } from "../../auth/store/auth.store";

interface IChat {
    chatHistory: any[];
    loading: boolean;
    error: string | null;
}

export const ChatStore = signalStore(
    { providedIn: 'root' },
    withState<IChat>({
        chatHistory: [],
        loading: false,
        error: null,
    }),

    withMethods((store, chatService = inject(ChatService), auth = inject(authStore)) => ({
        chatWithAiMentor: async (message: string) => {
            if (store.loading()) return;
            const version = auth.sessionVersion();
            patchState(store, { loading: true })

            const history = store.chatHistory();
            patchState(store, {
                chatHistory: [...history, { from: 'user', text: message }, { from: 'assistant', text: '' }]
            })

            try {
                await chatService.aiChatApi(message, (chunk: string) => {
                    if (version === auth.sessionVersion()) {
                        patchState(store, (state) => {
                            const currentHistory = [...state.chatHistory];
                            const lastIndex = currentHistory.length - 1;

                            currentHistory[lastIndex] = {
                                ...currentHistory[lastIndex],
                                text: currentHistory[lastIndex].text + (chunk !== 'undefined' ? chunk : '')
                            };

                            return { chatHistory: currentHistory };
                        });
                    }
                })
            } catch (error: any) {
                if (version === auth.sessionVersion()) patchState(store, { error: error?.message || "Something went wrong" });
            } finally {
                if (version === auth.sessionVersion()) patchState(store, { loading: false })
            }
        },

    })),
    withHooks({
        onInit(store) {
            const auth = inject(authStore);
            effect(() => {
                auth.sessionVersion();
                patchState(store, { chatHistory: [], loading: false, error: null });
            });
        }
    })
)
