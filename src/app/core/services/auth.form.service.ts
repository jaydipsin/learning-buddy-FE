import { Injectable } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Role } from '../../shared/models/global.interface';

const matchingPasswords = (password: string, confirmation: string) => (group: AbstractControl) =>
  group.get(password)?.value === group.get(confirmation)?.value ? null : { passwordMismatch: true };

const nameValidators = [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)];
const emailValidators = [Validators.required, Validators.email, Validators.maxLength(254)];
const passwordByteLimit = (field: AbstractControl) =>
  new TextEncoder().encode(field.value || '').length <= 72 ? null : { passwordByteLimit: true };
const passwordValidators = [Validators.required, Validators.minLength(8), passwordByteLimit];

@Injectable({
  providedIn: 'root',
})
export class AuthFormService {
  constructor(private fb: FormBuilder) {}

  createRegisterForm(): FormGroup {
    return this.fb.group({
      userName: ['', nameValidators],
      email: ['', emailValidators],
      password: ['', passwordValidators],
      confirmPassword: ['', passwordValidators],
      role: [Role.Student, Validators.required],
      course: this.fb.array([]),
    }, { validators: matchingPasswords('password', 'confirmPassword') });
  }

  createCompleteProfileForm(): FormGroup {
    return this.fb.group({
      userName: ['', nameValidators],
      course: this.fb.array([]),
    });
  }

  createOtpForm(): FormGroup {
    return this.fb.group({
      email: ['', emailValidators],
      otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    });
  }

  createLoginForm(): FormGroup {
    return this.fb.group({
      email: ['', emailValidators],
      password: ['', [Validators.required, passwordByteLimit]],
    });
  }

  createForgotPasswordForm(): FormGroup {
    return this.fb.group({
      email: ['', emailValidators],
    });
  }

  createResetPasswordForm(): FormGroup {
    return this.fb.group({
      newPassword: ['', passwordValidators],
      confirmNewPassword: ['', passwordValidators],
    }, { validators: matchingPasswords('newPassword', 'confirmNewPassword') });
  }
}

