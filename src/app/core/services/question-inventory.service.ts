import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { IUserProfile } from '../../shared/models/global.interface';

export interface QuestionCounts {
  totalQuestions: number;
  verifiedQuestions: number;
  availableQuestions: number;
}

export interface InventoryYear extends QuestionCounts { year: number; }

export interface InventorySubject extends QuestionCounts {
  name: string;
  topics: (QuestionCounts & { name: string })[];
}

export interface InventoryPaper extends QuestionCounts {
  id: string;
  year: number;
  bookletCode: string | null;
  label: string;
  expectedQuestions: number | null;
  complete: boolean;
  benchmarkPaper: string | null;
  durationSeconds: number | null;
  correctMarks?: number;
  negativeMarks?: number;
  maximumMarks?: number;
  subjects: string[];
}

export interface QuestionInventory extends QuestionCounts {
  courseId: string;
  courseName: string;
  updatedAt: string;
  defaultQuestionCount: number;
  maxPracticeQuestions?: number;
  defaultDurationSeconds: number;
  correctMarks: number;
  negativeMarks: number;
  years: InventoryYear[];
  subjects: InventorySubject[];
  difficulties: (QuestionCounts & { difficulty: 'easy' | 'medium' | 'hard' })[];
  papers: InventoryPaper[];
  recommendation?: { subject: string; reason: string; availableQuestions: number };
  mistakePractice?: { sourceAttemptId: string; availableQuestions: number } | null;
}

export function activeCourseId(profile: IUserProfile | null | undefined): string | undefined {
  const courses = profile?.course ?? [];
  return (courses.find((course) => course.isCurrentlyActive) ?? courses[0])?.id;
}

export function availableBenchmarks(inventory: QuestionInventory | undefined): InventoryPaper[] {
  return inventory?.papers.filter((paper) =>
    !!paper.benchmarkPaper && paper.complete &&
    paper.expectedQuestions != null && paper.expectedQuestions > 0 &&
    paper.availableQuestions === paper.expectedQuestions &&
    paper.durationSeconds != null && paper.durationSeconds > 0,
  ) ?? [];
}

export function availableBenchmark(inventory: QuestionInventory | undefined): InventoryPaper | undefined {
  return availableBenchmarks(inventory)[0];
}

export function availableSubject(inventory: QuestionInventory | undefined, name: string | undefined): InventorySubject | undefined {
  const normalized = name?.trim().toLowerCase();
  return inventory?.subjects.find((subject) =>
    subject.availableQuestions > 0 && subject.name.trim().toLowerCase() === normalized,
  );
}

@Injectable({ providedIn: 'root' })
export class QuestionInventoryService {
  private readonly http = inject(HttpClient);

  getConfiguration(courseId: string, sourceAttemptId?: string) {
    return this.http.get<{ success: boolean; data: QuestionInventory }>(
      `${BASE_BACKEND_URL}/api/test/configuration`,
      { params: sourceAttemptId ? { courseId, sourceAttemptId } : { courseId } },
    ).pipe(map(({ success, data }) => {
      if (!success || data?.courseId !== courseId) {
        throw new Error('Could not load the selected course inventory.');
      }
      return data;
    }));
  }
}
