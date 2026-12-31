import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StudyIcon } from '../../../shared/components/ui';
import { ChatStore } from '../store/chat.store';
import { ChatMemory } from '../service/chat.service';

@Component({
  selector: 'app-buddy-memory',
  imports: [FormsModule, StudyIcon],
  templateUrl: './buddy-memory.html',
  styleUrl: './buddy-memory.css',
})
export class BuddyMemory {
  readonly chat = inject(ChatStore);
  readonly draft = signal<ChatMemory | null>(null);
  readonly confirming = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('memoryDialog');

  constructor() {
    effect(() => {
      const memory = this.chat.memory();
      const draft = this.draft();
      if (draft && memory?.revision !== draft.revision) this.dialog().nativeElement.close();
    });
  }

  open() {
    const memory = this.chat.memory();
    if (!memory) return;
    this.chat.clearMemoryError();
    this.confirming.set(false);
    this.draft.set({ ...memory });
    this.dialog().nativeElement.showModal();
  }

  save(clear: boolean) {
    const draft = this.draft();
    if (draft) this.chat.updateMemory(draft, clear);
  }
}
