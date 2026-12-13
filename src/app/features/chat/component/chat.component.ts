import { CommonModule } from "@angular/common";
import { Component, inject, input, model } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ChatStore } from "../store/chat.store";
import { ChatService } from "../service/chat.service";

@Component({
    selector: "app-chat",
    templateUrl: "./chat.component.html",
    styleUrls: ["./chat.component.css"],
    standalone: true,
    imports: [CommonModule, FormsModule]
})
export class ChatComponent {
    chatStore = inject(ChatStore);
    chatService = inject(ChatService);

    readonly embedded = input(false);
    readonly draft = model('');

    sendQuickPrompt(text: string) {
        this.draft.set(text);
        this.sendMessage();
    }

    async sendMessage() {
        if (this.draft().trim()) {
            const message = this.draft();
            this.draft.set('');
            this.chatStore.chatWithAiMentor(message);
        }
    }
}
