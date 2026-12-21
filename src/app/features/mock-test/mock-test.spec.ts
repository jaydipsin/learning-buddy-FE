import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ActiveMockTestService } from '../../core/services/active-mock-test.service';
import { MockTest } from './mock-test';
import { QuestionPrompt } from './question-prompt';
import { StudyText } from './study-text';

vi.mock('@ionic/angular/standalone', () => ({ AlertController: class {} }));

describe('Mock test reading view', () => {
  it('keeps subscripts and powers attached, including signs and isotope labels', () => {
    const fixture = TestBed.createComponent(StudyText);
    fixture.componentRef.setInput('text', '[Co(NH₃)₆]³⁺ ⇌ 10⁻¹² × εᵣ + ²³⁵₉₂U');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toBe('[Co(NH3)6]3+ ⇌ 10−12 × εr + 23592U');
    expect([...el.querySelectorAll('sup')].map(s => s.textContent)).toEqual(['3+', '−12', '235']);
    expect([...el.querySelectorAll('sub')].map(s => s.textContent)).toEqual(['3', '6', 'r', '92']);
    expect(el.querySelector('.nuclide')?.textContent).toBe('23592U');
  });

  it('keeps bar and hat notation distinct and treats unknown notation as plain text', () => {
    const fixture = TestBed.createComponent(StudyText);
    fixture.componentRef.setInput('text', 'A̅ + k̂ < 2 <img src=x> CO2 / 1.5 × 10^3');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.bar')?.textContent).toBe('A');
    expect(el.querySelector('.hat')?.textContent).toBe('k');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x> CO2 / 1.5 × 10^3');
  });

  it('handles both matching formats, including commas within an entry', () => {
    const fixture = TestBed.createComponent(QuestionPrompt);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('prompt',
      'Match.\nList I: (a) First, with detail, (b) Second\nList II: (i) H₂O, (ii) NO\nChoose one.');
    fixture.detectChanges();
    expect(el.querySelectorAll('li')).toHaveLength(4);
    expect(el.querySelector('li')?.textContent).toBe('(a) First, with detail');
    expect(el.querySelector('sub')?.textContent).toBe('2');
    expect(el.textContent).toContain('Choose one.');
    fixture.componentRef.setInput('prompt',
      'Match.\nName\n(a) A\n(b) B\n(c) C\n(d) D\nUse\n(i) I\n(ii) II\n(iii) III\n(iv) IV');
    fixture.detectChanges();
    expect(el.querySelectorAll('li')).toHaveLength(8);
    expect(el.querySelectorAll('h3')[1].textContent).toBe('Use');
  });

  it('aligns complete truth tables and preserves incomplete rows as text', () => {
    const fixture = TestBed.createComponent(QuestionPrompt);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('prompt', 'A   B   Y\n0   0   1\n0   1   0\nWhat is Y?');
    fixture.detectChanges();
    expect(el.querySelectorAll('th')).toHaveLength(3);
    expect(el.querySelectorAll('td')).toHaveLength(6);
    fixture.componentRef.setInput('prompt', 'A   B   Y\n0   1\nStatement II: x < y');
    fixture.detectChanges();
    expect(el.querySelector('table')).toBeNull();
    expect(el.textContent).toContain('0   1');
    expect(el.querySelector('strong')?.textContent?.trim()).toBe('Statement II:');
  });

  it('submits the original label, resets the next radio group and locks saved answers', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActiveMockTestService, useValue: {} },
        { provide: ActivatedRoute, useValue: {
          queryParamMap: of(convertToParamMap({ attemptId: 'attempt' })),
        } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MockTest);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const questions = ['one', 'two'].map(id => ({
      id, subject: 'Physics', prompt: 'Find ε₀', passageText: 'Take π = 3.14',
      options: [{ label: 'A', text: '10⁻⁶' }, { label: 'B', text: '10⁶' }],
    }));
    http.expectOne(req => req.url.endsWith('/attempts/attempt/questions')).flush({
      data: {
        questions, testId: 'test', remainingSeconds: 600, serverTime: 0, expiresAt: 600000,
        status: 'in-progress', answers: [],
      },
    });
    // The HTTP response resolves firstValueFrom before Angular renders the attempt.
    await Promise.resolve();
    fixture.detectChanges();
    expect(el.querySelector('.question-passage')?.textContent).toBe('Take π = 3.14');
    el.querySelectorAll('input')[1].click();
    el.querySelector<HTMLButtonElement>('[aria-label="Larger text"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.large-text .selected sup')?.textContent).toBe('6');
    el.querySelector<HTMLButtonElement>('.question-actions .btn-primary')!.click();
    const request = http.expectOne(req => req.url.endsWith('/submit-answer/attempt'));
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ testId: 'test', questionId: 'one', answer: 'B' });
    request.flush({ success: true });
    await Promise.resolve();
    fixture.detectChanges();
    expect(el.querySelector('input:checked')).toBeNull();
    fixture.componentInstance.previousQuestion();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input:checked')?.value).toBe('B');
    expect(el.querySelector('fieldset')?.disabled).toBe(true);
    http.verify();
  });
});
