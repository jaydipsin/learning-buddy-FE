import { Component, ElementRef, afterRenderEffect, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { StudyIcon } from '../../../shared/components/ui';
import { StudyText } from '../../mock-test/study-text';
import { BuddyReply } from './buddy-reply';
import { BuddyMemory } from './buddy-memory';
import { ChatStore } from '../store/chat.store';
import { ReviewReference } from '../service/chat.service';

@Component({
  selector: 'app-chat',
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
  imports: [FormsModule, StudyIcon, StudyText, BuddyReply, BuddyMemory],
})
export class ChatComponent {
  readonly chat = inject(ChatStore);
  readonly embedded = input(false);
  readonly draft = model('');
  readonly review = signal<ReviewReference | undefined>(undefined);
  readonly busy = computed(() => this.chat.loading() || this.chat.restoring() || this.chat.saving());
  readonly canSend = computed(() => !this.busy() && !!this.chat.course() && !!this.draft().trim());
  private readonly messages = viewChild<ElementRef<HTMLElement>>('messages');
  private follow = true;

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    const attemptId = params.get('attemptId');
    const number = Number(params.get('question'));
    if (attemptId && /^[a-f\d]{24}$/i.test(attemptId) && Number.isInteger(number) && number > 0) {
      this.review.set({ attemptId, number });
      this.draft.set('Explain this question and help me understand the correct answer.');
    }
    afterRenderEffect(() => {
      this.chat.history();
      this.chat.reply();
      this.chat.pending();
      const list = this.messages()?.nativeElement;
      if (list && this.follow) list.scrollTop = list.scrollHeight;
    });
  }

  onScroll(list: HTMLElement) {
    this.follow = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  }

  send(message = this.draft()) {
    if (this.busy() || !message.trim() || !this.chat.course()) return;
    this.follow = true;
    void this.chat.ask(message, this.review());
    this.draft.set('');
  }

  onKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }
}
