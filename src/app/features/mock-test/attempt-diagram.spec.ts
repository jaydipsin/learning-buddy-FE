import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AttemptDiagram } from './attempt-diagram';

describe('AttemptDiagram', () => {
  const ref = '/media/pyq/neet-2020/q1-asset-1-1234567890.png';

  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));

  it('requests a diagram through its owning attempt, retries failures, and releases the image', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AttemptDiagram);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:diagram');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const available = vi.fn();
    fixture.componentInstance.availabilityChange.subscribe(available);
    fixture.componentRef.setInput('attemptId', 'attempt-1');
    fixture.componentRef.setInput('ref', ref);
    fixture.detectChanges();
    const endpoint = '/api/test/attempts/attempt-1/diagrams/neet-2020/q1-asset-1-1234567890.png';
    http.expectOne(request => request.url.endsWith(endpoint)).flush(new Blob(), { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Retry image');
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    const retry = http.expectOne(request => request.url.endsWith(endpoint));
    expect(retry.request.responseType).toBe('blob');
    retry.flush(new Blob(['diagram'], { type: 'image/png' }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('load'));
    expect(create).toHaveBeenCalledOnce();
    expect(available).toHaveBeenLastCalledWith(true);
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('blob:diagram');
    fixture.destroy();
    expect(revoke).toHaveBeenCalledWith('blob:diagram');
    create.mockRestore();
    revoke.mockRestore();
    http.verify();
  });

  it('does not request an untrusted image reference', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AttemptDiagram);
    fixture.componentRef.setInput('attemptId', 'attempt-1');
    fixture.componentRef.setInput('ref', '/media/pyq/../source-answer.png');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('could not be loaded');
    http.verify();
  });
});
