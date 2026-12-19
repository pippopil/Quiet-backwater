import { WORK_JOBS } from './data/catalog';
import type { DeliveryJobState, JobSpec } from './types';

export function buildCargoMeta(job: JobSpec): { cargoName: string; cargoWeightKg: number } {
  const titleLower = job.title.toLowerCase();
  if (titleLower.includes('бочк') || titleLower.includes('рыб')) {
    return { cargoName: 'Ящики со свежей рыбой', cargoWeightKg: 420 };
  }
  if (titleLower.includes('снаст') || titleLower.includes('снаряж')) {
    return { cargoName: 'Поддоны со снастями', cargoWeightKg: 310 };
  }
  if (titleLower.includes('дров') || titleLower.includes('лес') || titleLower.includes('доск')) {
    return { cargoName: 'Брус и пиломатериалы', cargoWeightKg: 680 };
  }
  if (titleLower.includes('генерат') || titleLower.includes('топлив') || titleLower.includes('болот')) {
    return { cargoName: 'Бочки ГСМ и запчасти', cargoWeightKg: 760 };
  }
  if (titleLower.includes('экспедиц') || titleLower.includes('поляр')) {
    return { cargoName: 'Полевой модуль и провизия', cargoWeightKg: 940 };
  }
  return { cargoName: 'Хозяйственный груз', cargoWeightKg: 380 };
}

export function createDeliveryJobState(jobId: string): DeliveryJobState | null {
  const job = WORK_JOBS.find((j) => j.id === jobId);
  if (!job) return null;
  const { cargoName, cargoWeightKg } = buildCargoMeta(job);
  return {
    jobId: job.id,
    title: job.title,
    stage: 'to_pickup',
    progress: 0,
    cargoName,
    cargoWeightKg,
    payRubles: job.payRubles,
    xpReward: job.xpReward,
  };
}

export function getCargoMassMultiplier(cargoWeightKg: number, isLoaded: boolean): number {
  if (!isLoaded || cargoWeightKg <= 0) return 1.0;
  // Slightly heavier acceleration/braking when carrying cargo
  return Math.max(0.76, 1.0 - cargoWeightKg / 3200);
}
