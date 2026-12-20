/**
 * Affiliate network hosts allowed as affiliate-link destinations, besides the
 * merchant's own domain (PHASE_8_PLAN row 7, D-079).
 *
 * Empty on purpose: which affiliate networks WorthACent joins is an
 * outstanding owner decision (O-9). Until hosts are added here, an affiliate
 * link can only point at the merchant's own website (for example a
 * merchant-run referral link). Add a network's tracking host only after the
 * owner has joined that network, e.g. "www.example-network.com".
 */
export const AFFILIATE_NETWORK_HOSTS: readonly string[] = [];
