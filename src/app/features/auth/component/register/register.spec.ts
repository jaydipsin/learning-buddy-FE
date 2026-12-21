import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Register } from './register';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ToastrService } from 'ngx-toastr';
import { vi } from 'vitest';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;

  beforeEach(async () => {
    sessionStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }],
    })
    .compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts with empty credentials and rejects mismatched passwords', () => {
    expect(component.registerForm.value.password).toBe('');
    component.registerForm.patchValue({
      userName: 'Student', email: 'student@example.com', password: 'password123', confirmPassword: 'password456',
    });
    component.chooseCourses();
    expect(component.registerForm.hasError('passwordMismatch')).toBe(true);
    expect(component.screen()).toBe('login');
  });

  it('accepts only numeric OTP digits', () => {
    const input = document.createElement('input');
    input.value = 'a';
    component.onOtpInput({ target: input } as unknown as Event, 0);
    expect(component.otp()[0]).toBe('');
    input.value = '123456';
    component.onOtpInput({ target: input } as unknown as Event, 0);
    expect(component.otp().join('')).toBe('123456');
  });
});
