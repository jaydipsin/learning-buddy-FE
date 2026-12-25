import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CompleteProfile } from './complete-profile';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ToastrService } from 'ngx-toastr';
import { vi } from 'vitest';

describe('CompleteProfile', () => {
  let component: CompleteProfile;
  let fixture: ComponentFixture<CompleteProfile>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompleteProfile],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }],
    })
    .compileComponents();

    fixture = TestBed.createComponent(CompleteProfile);
    component = fixture.componentInstance;
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/api/learning-buddy/courses'))
      .flush({ courses: [{ _id: 'course-id', name: 'NEET' }] });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not prepopulate a fake name or allow an empty course selection', () => {
    expect(component.completeProfileForm.value.userName).toBe('');
    expect(component.isStep1Valid()).toBe(false);
    expect(component.isStep2Valid()).toBe(false);
    component.toggleCourse('course-id');
    expect(component.isStep2Valid()).toBe(true);
  });
});
