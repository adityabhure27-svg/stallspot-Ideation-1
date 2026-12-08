import { rpc } from './api'

/** Version of the Terms + Privacy Policy users accept. Must match platform_settings.legal.version. */
export const LEGAL_VERSION = '2026-12-08'

export type LegalInfo = {
  version: string; entity_name: string | null; entity_type: string | null; address: string | null; city: string | null
  email: string | null; phone: string | null; grievance_officer: string | null; grievance_designation: string | null
  grievance_email: string | null; grievance_phone: string | null; gst_registered: boolean; gstin: string | null
}
let cache: Promise<LegalInfo> | null = null
export const loadLegal = () => (cache ??= rpc('get_legal_info', {}).then(v => (v ?? {}) as LegalInfo).catch(e => { cache = null; throw e }))
export const clearLegalCache = () => { cache = null }

/** Pages under /legal, in footer order. */
export const LEGAL_DOCS: [slug: string, title: string][] = [
  ['terms', 'Terms of Use'], ['privacy', 'Privacy Policy'], ['organizer-terms', 'Organizer Terms'], ['vendor-terms', 'Vendor Terms'],
  ['refunds', 'Refunds & Cancellation'], ['community', 'Community Guidelines'], ['cookies', 'Cookies & Storage'],
  ['grievance', 'Grievances & Contact'], ['licences', 'Licences & Credits'],
]
