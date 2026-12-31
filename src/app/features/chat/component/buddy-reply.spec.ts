import { TestBed } from '@angular/core/testing';
import { BuddyReply } from './buddy-reply';

describe('AI Buddy reply formatting', () => {
  function render(text: string): HTMLElement {
    const fixture = TestBed.createComponent(BuddyReply);
    fixture.componentRef.setInput('text', text);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('renders emphasis, steps, formulas and chemical notation without exposing markup', () => {
    const reply = render('**Photosynthesis**\n- **Input** CO₂\n- Water\n1. Start\n2. Finish\n$$v = \\frac{d}{t}$$');
    expect(reply.querySelector('h3')?.textContent).toBe('Photosynthesis');
    expect(reply.querySelectorAll('ul li')).toHaveLength(2);
    expect(reply.querySelector('strong')?.textContent).toBe('Input');
    expect(reply.querySelector('sub')?.textContent).toBe('2');
    expect(reply.querySelectorAll('ol li')).toHaveLength(2);
    expect(reply.querySelector('.formula')?.textContent).toContain('v = (d)/(t)');
  });

  it('renders comparison tables as text and keeps model-supplied HTML inert', () => {
    const reply = render('| Feature | Mitosis |\n|---|---|\n| Cells | **2** |\n<img src=x onerror=alert(1)>');
    expect(reply.querySelectorAll('th')).toHaveLength(2);
    expect(reply.querySelector('td strong')?.textContent).toBe('2');
    expect(reply.querySelector('img')).toBeNull();
    expect(reply.textContent).toContain('<img src=x');
  });
});
