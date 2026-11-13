/** Public read-only DTOs. MBA remains owner of its domain and database. */
export type IdeologyLabel = 'LEFT' | 'CENTER_LEFT' | 'CENTER' | 'CENTER_RIGHT' | 'RIGHT' | 'UNCLEAR';
export interface MediaCountry { id: string; code: string; name: string }
export interface MediaBiasSummary { status: 'INSUFFICIENT_DATA' | 'ANALYZED'; dominantLabel: IdeologyLabel | null; totalPoliticalArticles: number; totalCompletedAnalyses: number }
export interface MediaOutlet { id: string; name: string; websiteUrl: string | null; countryId: string; biasSummary?: MediaBiasSummary | null }
export interface MediaBiasProfile extends MediaBiasSummary { outletId: string; minimumSampleRequired: number; distribution: Record<IdeologyLabel, number> }
export interface MediaFeed { id: string; outletId: string; url: string; category: string | null; isActive: boolean; lastCheckedAt: string | null }
