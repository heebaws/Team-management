import type {
  BusinessSettings,
  Member,
  Notice,
  Product,
  Purchase,
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';
import {
  buildAncestorChain,
  computeRankForMember,
  DEFAULT_USER_PASSWORD,
} from './treeLogic';

const BASE_TIME = '2026-12-01T09:00:00.000Z';

export const DEFAULT_SETTINGS: BusinessSettings = {
  id: 'global',
  rootMemberId: 'none',
  appName: 'Heebaws',
  payoutRate: 0.125,
  rankBasis: 'weaker_branch',
  currencySymbol: '₹',
  updatedAt: BASE_TIME,
};

export const STARTER_RANK_RULES: RankRule[] = [
  { id: 'rank-1', level: 1, name: 'BRONZE', minBv: 10000, rewardNote: '10,000 Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-2', level: 2, name: 'SILVER', minBv: 25000, rewardNote: '25,000 Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-3', level: 3, name: 'STAR', minBv: 50000, rewardNote: '50,000 Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-4', level: 4, name: 'RUBY', minBv: 100000, rewardNote: '100,000 (1 Lac) Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-5', level: 5, name: 'CO-ORDINATOR', minBv: 175000, rewardNote: '175,000 (1.75 Lac) Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-6', level: 6, name: 'TEAM COORDINATOR (TC)', minBv: 250000, rewardNote: '2.5 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-7', level: 7, name: 'AREA TEAM COORDINATOR (ATC)', minBv: 500000, rewardNote: '5 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-8', level: 8, name: 'DISTRICT TEAM COORDINATOR (DTC)', minBv: 750000, rewardNote: '7.5 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-9', level: 9, name: 'ZONAL TEAM COORDINATOR (ZTC)', minBv: 1500000, rewardNote: '15 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-10', level: 10, name: 'STATE TEAM COORDINATOR (STC)', minBv: 2500000, rewardNote: '25 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-11', level: 11, name: 'REGIONAL TEAM COORDINATOR (RTC)', minBv: 7500000, rewardNote: '75 Lac Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-12', level: 12, name: 'NATIONAL TEAM COORDINATOR (NTC)', minBv: 20000000, rewardNote: '2 Crore Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-13', level: 13, name: 'CONTINENTAL TEAM COORDINATOR (CTC)', minBv: 50000000, rewardNote: '5 Crore Matching GBV', updatedAt: BASE_TIME },
  { id: 'rank-14', level: 14, name: 'INTERNATIONAL TEAM COORDINATOR (ITC)', minBv: 100000000, rewardNote: '10 Crore Matching GBV', updatedAt: BASE_TIME },
];

export const STARTER_PRODUCTS: Product[] = [
  { id: 'prod-1', sku: 'HB-W101', name: 'Botanical Vitality Elixir (500ml)', category: 'Wellness', price: 1850, bv: 500, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
  { id: 'prod-2', sku: 'HB-W102', name: 'Daily Immunity Complex (60 Caps)', category: 'Wellness', price: 1100, bv: 300, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
  { id: 'prod-3', sku: 'HB-S201', name: 'Mineral Glow Renewal Serum', category: 'Skincare', price: 2400, bv: 700, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
  { id: 'prod-4', sku: 'HB-H301', name: 'Pure Aroma Diffuser Pack', category: 'Home Care', price: 3600, bv: 1000, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
  { id: 'prod-5', sku: 'HB-K401', name: 'Business Builder Starter Kit', category: 'Starter Kits', price: 5400, bv: 1500, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
  { id: 'prod-6', sku: 'HB-N501', name: 'Organic Green Matcha Blend', category: 'Nutrition', price: 950, bv: 250, active: true, createdAt: BASE_TIME, updatedAt: BASE_TIME },
];

export const STARTER_NOTICES: Notice[] = [
  {
    id: 'notice-1',
    title: 'Branch Volume & Rank Recognition — December Drive',
    body: 'All confirmed BV entries automatically credit your selected Branch 1, Branch 2, or Main ID Personal BV and roll up through upline branch totals immediately. Ranks upgrade upward automatically as your team branch volume grows.',
    category: 'Poster',
    posterUrl: '/src/assets/images/poster_rank_recognition_1796965840048.jpg',
    pinned: true,
    createdAt: '2026-12-08T10:00:00.000Z',
    updatedAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'notice-2',
    title: 'Direct BV Logging Across Branch 1, Main ID & Branch 2',
    body: 'Members and leaders can now log BV directly into Branch 1, Main ID (Personal), or Branch 2 inside the Log BV portal, and review every entry in the BV Ledger.',
    category: 'Announcement',
    posterUrl: '/src/assets/images/poster_product_showcase_1796965842336.jpg',
    pinned: false,
    createdAt: '2026-12-05T14:30:00.000Z',
    updatedAt: '2026-12-05T14:30:00.000Z',
  },
  {
    id: 'notice-3',
    title: 'Branch Volume Tracking & Matched BV Guide',
    body: 'This portal tracks Personal BV, Branch 1 BV, and Branch 2 BV across your network. Matched BV is always the smaller of your active Branch 1 and Branch 2 volumes (for example, 8,000 BV on Branch 1 and 5,000 BV on Branch 2 gives 5,000 Matched BV with 3,000 BV remaining on Branch 1).',
    category: 'Announcement',
    posterUrl: '',
    pinned: false,
    createdAt: '2026-12-02T09:15:00.000Z',
    updatedAt: '2026-12-02T09:15:00.000Z',
  },
];

interface RawSeedMember {
  id: string;
  memberCode: string;
  name: string;
  mobile: string;
  teamName: string;
  place: string;
  uplineId: string | null;
  uplineBranch: 1 | 2;
  personalBv: number;
  branch1TotalBv: number;
  branch2TotalBv: number;
  branch1ActiveBv: number;
  branch2ActiveBv: number;
  remarks: string;
  pinCode: string;
  createdAt: string;
}

export const UMER_OP_PROFILE = {
  id: '4244898836',
  memberCode: '4244898836',
  name: 'UMER OP',
  mobile: '9947311511',
  teamName: 'Heebaws Top Admin',
  place: 'PANNUR',
  personalBv: 146437,
  branch1TotalBv: 57257359,
  branch2TotalBv: 79692554,
  branch1ActiveBv: 57257359,
  branch2ActiveBv: 79692554,
} as const;

export const SADAKKATHULLA_PROFILE = {
  id: '4281071719',
  memberCode: '4281071719',
  name: 'SADAKKATHULLA',
  mobile: '9061921511',
  teamName: 'Sadakkathulla Team',
  place: 'PANNUR',
  uplineId: '4244898836',
  uplineBranch: 1 as const,
  personalBv: 19500,
  branch1TotalBv: 1268549,
  branch2TotalBv: 1020150,
  branch1ActiveBv: 1268549,
  branch2ActiveBv: 1020150,
} as const;

export const LEGACY_DEMO_MEMBER_IDS = [
  'hb-001',
  'hb-002',
  'hb-003',
  'hb-004',
  'hb-005',
  'hb-006',
  'hb-007',
  'hb-008',
  'hb-009',
  'hb-010',
  'hb-011',
  'hb-012',
  'hb-013',
  'hb-014',
  'hb-015',
  'hb-016',
] as const;

export const LEGACY_DEMO_PURCHASE_IDS = [
  'pur-001',
  'pur-002',
  'pur-003',
  'pur-004',
  'pur-005',
  'pur-006',
  'pur-007',
  'pur-008',
  'pur-009',
  'pur-010',
  'pur-011',
  'pur-012',
  'pur-013',
] as const;

export const STARTER_SUB_ADMINS: SubAdmin[] = [
  {
    id: 'adm-umer-op',
    username: '4244898836',
    displayName: 'UMER OP',
    password: DEFAULT_USER_PASSWORD,
    scopedMemberId: '4244898836',
    appName: 'Heebaws',
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
  {
    id: 'adm-sadakkathulla',
    username: '4281071719',
    displayName: 'SADAKKATHULLA',
    password: DEFAULT_USER_PASSWORD,
    scopedMemberId: '4281071719',
    appName: 'Heebaws',
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
];

const RAW_MEMBERS: RawSeedMember[] = [
  {
    id: UMER_OP_PROFILE.id,
    memberCode: UMER_OP_PROFILE.memberCode,
    name: UMER_OP_PROFILE.name,
    mobile: UMER_OP_PROFILE.mobile,
    teamName: UMER_OP_PROFILE.teamName,
    place: UMER_OP_PROFILE.place,
    uplineId: null,
    uplineBranch: 1,
    personalBv: UMER_OP_PROFILE.personalBv,
    branch1TotalBv: UMER_OP_PROFILE.branch1TotalBv,
    branch2TotalBv: UMER_OP_PROFILE.branch2TotalBv,
    branch1ActiveBv: UMER_OP_PROFILE.branch1ActiveBv,
    branch2ActiveBv: UMER_OP_PROFILE.branch2ActiveBv,
    remarks: 'Top Network Admin above all',
    pinCode: DEFAULT_USER_PASSWORD,
    createdAt: '2026-08-15T08:00:00.000Z',
  },
  {
    id: SADAKKATHULLA_PROFILE.id,
    memberCode: SADAKKATHULLA_PROFILE.memberCode,
    name: SADAKKATHULLA_PROFILE.name,
    mobile: SADAKKATHULLA_PROFILE.mobile,
    teamName: SADAKKATHULLA_PROFILE.teamName,
    place: SADAKKATHULLA_PROFILE.place,
    uplineId: SADAKKATHULLA_PROFILE.uplineId,
    uplineBranch: SADAKKATHULLA_PROFILE.uplineBranch,
    personalBv: SADAKKATHULLA_PROFILE.personalBv,
    branch1TotalBv: SADAKKATHULLA_PROFILE.branch1TotalBv,
    branch2TotalBv: SADAKKATHULLA_PROFILE.branch2TotalBv,
    branch1ActiveBv: SADAKKATHULLA_PROFILE.branch1ActiveBv,
    branch2ActiveBv: SADAKKATHULLA_PROFILE.branch2ActiveBv,
    remarks: 'User & Admin under UMER OP (Branch 1)',
    pinCode: DEFAULT_USER_PASSWORD,
    createdAt: '2026-08-20T08:00:00.000Z',
  },
];

export function createStarterDataset(): {
  members: Member[];
  products: Product[];
  purchases: Purchase[];
  rankRules: RankRule[];
  notices: Notice[];
  settlements: Settlement[];
  settings: BusinessSettings;
  subAdmins: SubAdmin[];
} {
  const members: Member[] = [];
  for (const raw of RAW_MEMBERS) {
    const chain = buildAncestorChain(members, raw.uplineId);
    const base: Member = {
      id: raw.id,
      memberCode: raw.memberCode,
      name: raw.name,
      mobile: raw.mobile,
      teamName: raw.teamName,
      place: raw.place,
      uplineId: raw.uplineId,
      uplineBranch: raw.uplineBranch,
      ancestorIds: chain.ancestorIds,
      ancestorUids: [],
      ownerUid: '',
      personalBv: raw.personalBv,
      branch1TotalBv: raw.branch1TotalBv,
      branch2TotalBv: raw.branch2TotalBv,
      branch1ActiveBv: raw.branch1ActiveBv,
      branch2ActiveBv: raw.branch2ActiveBv,
      totalPaidIncome: 0,
      rankLevel: 0,
      rankName: 'Starter',
      remarks: raw.remarks,
      pinCode: raw.pinCode,
      createdAt: raw.createdAt,
      updatedAt: raw.createdAt,
    };
    const rank = computeRankForMember(base, STARTER_RANK_RULES, DEFAULT_SETTINGS.rankBasis);
    members.push({
      ...base,
      rankLevel: rank.rankLevel,
      rankName: rank.rankName,
    });
  }

  return {
    members,
    products: STARTER_PRODUCTS,
    purchases: [],
    rankRules: STARTER_RANK_RULES,
    notices: STARTER_NOTICES,
    settlements: [],
    settings: DEFAULT_SETTINGS,
    subAdmins: STARTER_SUB_ADMINS,
  };
}
