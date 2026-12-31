// Formatos de contracts/team-dashboard.yaml (espelho do que a API devolve).
export type Role = 'backend' | 'frontend' | 'mobile' | 'qa' | 'design';
export type Level = 'junior' | 'mid' | 'senior';
export type ProjectStatus = 'on_track' | 'at_risk' | 'late';

export interface Member { id: string; name: string; role: Role; level: Level; weeklyHours: number }
export interface Project { id: string; name: string; status: ProjectStatus }
export interface DeliveryWeek {
  weekStart: string; itemsDone: number; leadTimeDaysMedian: number; deployments: number; changeFailureRate: number;
}
export interface Allocation { projectId: string; hours: number }
export interface Capacity { memberId: string; weekStart: string; availableHours: number; allocations: Allocation[] }
export interface ActionItem { id: string; text: string; done: boolean }
export interface OneOnOne { id: string; memberId: string; date: string; notes: string; actionItems: ActionItem[] }
