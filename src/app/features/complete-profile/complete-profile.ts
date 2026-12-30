import { Component, inject, OnInit, signal } from '@angular/core';
import { ReactiveFormsModule, FormArray, FormControl } from '@angular/forms';
import { MoodPicker, avatarSource, defaultAvatar } from '../../shared/components/ui';
import { AuthFormService } from '../../core/services/auth.form.service';
import { authStore } from '../auth/store/auth.store';
import { ToastrService } from 'ngx-toastr';

import { IonContent } from '@ionic/angular/standalone';

@Component({
  selector: 'app-complete-profile',
  imports: [ReactiveFormsModule, IonContent, MoodPicker],
  templateUrl: './complete-profile.html',
  styleUrl: './complete-profile.css',
})
export class CompleteProfile implements OnInit {

  // Theme and UI States
  isDarkMode = false;
  currentStep = signal(1);
  selectedAvatar = signal<string>(defaultAvatar);
  selectedCommitment = signal('5h');

  // Forms
  readonly store = inject(authStore);
  readonly completeProfileForm = inject(AuthFormService).createCompleteProfileForm();
  readonly courses = this.store.courses;
  private readonly toastr = inject(ToastrService);

  ngOnInit(): void {
    const user = this.store.userData();
    this.selectedAvatar.set(avatarSource(user?.avatar));
    this.completeProfileForm.patchValue({ userName: user?.userName || '' });
    for (const course of user?.course || []) {
      if (course.id) this.courseFormArray.push(new FormControl(course.id));
    }
    void this.store.getAllCourses();
  }

  // Getters
  get courseFormArray(): FormArray {
    return this.completeProfileForm.get('course') as FormArray;
  }

  // Actions
  setCommitment(hours: string) {
    this.selectedCommitment.set(hours);
  }

  toggleCourse(id: string) {
    const courses = this.courseFormArray;
    const index = courses.value.indexOf(id);
    if (index === -1) {
      courses.push(new FormControl(id));
    } else {
      courses.removeAt(index);
    }
  }

  isCourseSelected(id: string): boolean {
    return this.courseFormArray.value.includes(id);
  }

  toggleTheme() {
    this.isDarkMode = !this.isDarkMode;
    document.body.classList.toggle('dark', this.isDarkMode);
  }

  // Validations per Step
  isStep1Valid(): boolean {
    const userNameControl = this.completeProfileForm.get('userName');
    userNameControl?.markAsTouched();
    return !!userNameControl?.valid;
  }

  isStep2Valid(): boolean {
    if (this.courseFormArray.length === 0) {
      this.toastr.warning('Please select at least one course before finishing.', 'Course Selection');
      return false;
    }
    return true;
  }

  // Step Navigation
  handleBack() {
    if (this.currentStep() > 1) {
      this.currentStep.update((step) => step - 1);
    }
  }

  handleNext() {
    if (this.store.isLoading() || this.store.coursesLoading()) return;
    // Step 1 check
    if (this.currentStep() === 1) {
      if (!this.isStep1Valid()) {
        this.toastr.error('Please enter a valid name.', 'Validation Error');
        return;
      }
      this.currentStep.set(2);
      return;
    }

    // Step 2 check (Final step)
    if (this.currentStep() === 2) {
      if (!this.isStep2Valid()) {
        return;
      }
      this.submitProfile();
    }
  }

  // Submit complete profile form
  submitProfile() {
    const userData = this.store.userData();
    const userId = userData?.id;

    if (!userId) {
      this.toastr.error('User ID not found. Please log in again.', 'Error');
      return;
    }

    const payload = {
      userName: this.completeProfileForm.value.userName.trim(),
      course: this.courseFormArray.value,
      avatar: this.selectedAvatar(),
    };

    this.store.completeProfile(payload);
  }
}
