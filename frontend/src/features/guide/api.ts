import { api } from '../../shared/http';

export type SkillInfo = { name: string; file: string; bytes: number; sha256: string };
export const skillInfo = () => api<SkillInfo>('GET', '/api/skills');
export const SKILL_URL = '/api/skills/convert-workshop-app.zip';
