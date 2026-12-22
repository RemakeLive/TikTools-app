import { tourModules } from '@/features/guided-help/tours/index.ts';

type DemoTourMetadata = { id: string; lifecycle?: 'public' | 'internal'; demo?: false };

/** Both the public catalog and URL entry point use the same availability flags. */
export function isDemoTourAvailable(tour: DemoTourMetadata): boolean {
  return tour.lifecycle !== 'internal' && tour.demo !== false;
}

export function isDemoTourParameter(id: string): boolean {
  return tourModules.some((tour) => tour.id === id && isDemoTourAvailable(tour));
}
