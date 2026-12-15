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
import { applyBvDeltaToTree, buildAncestorChain, DEFAULT_USER_PASSWORD } from './treeLogic';

const BASE_TIME = '2026-12-01T09:00:00.000Z';

export const DEFAULT_SETTINGS: BusinessSettings = {
  id: 'global',
  rootMemberId: 'hb-001',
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
    title: 'Payout Rule Reminder: 12.5% on Matched Branch BV',
    body: 'Example: If your Branch 1 has 8,000 BV and Branch 2 has 5,000 BV, your payout is 12.5% × 5,000 = 625. The remaining 3,000 BV on Branch 1 stays active and carries forward to the next payout cycle.',
    category: 'Payout',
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
  remarks: string;
  pinCode: string;
  createdAt: string;
}

const RAW_MEMBERS: RawSeedMember[] = [
  { id: 'hb-001', memberCode: 'HB-001', name: 'Swabeeh VM (Main ID)', mobile: '9847001001', teamName: 'Heebaws Core', place: 'Kozhikode', uplineId: null, uplineBranch: 1, remarks: 'Founder Main Top ID', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-01T08:00:00.000Z' },
  { id: 'hb-002', memberCode: 'HB-002', name: 'Amina Rahman', mobile: '9847001002', teamName: 'Malabar Titans', place: 'Malappuram', uplineId: 'hb-001', uplineBranch: 1, remarks: 'Branch 1 anchor leader', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-04T09:00:00.000Z' },
  { id: 'hb-003', memberCode: 'HB-003', name: 'Faisal Kareem', mobile: '9847001003', teamName: 'Cochin Pioneers', place: 'Kochi', uplineId: 'hb-001', uplineBranch: 2, remarks: 'Branch 2 anchor leader', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-05T10:00:00.000Z' },
  { id: 'hb-004', memberCode: 'HB-004', name: 'Neha Nair', mobile: '9847001004', teamName: 'Malabar Titans', place: 'Kozhikode', uplineId: 'hb-002', uplineBranch: 1, remarks: 'Consistent retail builder', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-10T11:00:00.000Z' },
  { id: 'hb-005', memberCode: 'HB-005', name: 'Roshan Mathew', mobile: '9847001005', teamName: 'Malabar Titans', place: 'Thrissur', uplineId: 'hb-002', uplineBranch: 2, remarks: 'Strong Branch 2 recruiter', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-12T11:30:00.000Z' },
  { id: 'hb-006', memberCode: 'HB-006', name: 'Safiya Ashraf', mobile: '9847001006', teamName: 'Cochin Pioneers', place: 'Ernakulam', uplineId: 'hb-003', uplineBranch: 1, remarks: 'Branch 1 coordinator', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-15T12:00:00.000Z' },
  { id: 'hb-007', memberCode: 'HB-007', name: 'Arjun Menon', mobile: '9847001007', teamName: 'Cochin Pioneers', place: 'Trivandrum', uplineId: 'hb-003', uplineBranch: 2, remarks: 'Expanding Trivandrum cluster', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-09-18T14:00:00.000Z' },
  { id: 'hb-008', memberCode: 'HB-008', name: 'Zainab Latheef', mobile: '9847001008', teamName: 'Calicut Achievers', place: 'Kozhikode', uplineId: 'hb-004', uplineBranch: 1, remarks: 'Top team builder', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-01T09:30:00.000Z' },
  { id: 'hb-009', memberCode: 'HB-009', name: 'Deepak Varghese', mobile: '9847001009', teamName: 'Calicut Achievers', place: 'Kannur', uplineId: 'hb-004', uplineBranch: 2, remarks: 'Active weekly BV contributor', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-03T10:15:00.000Z' },
  { id: 'hb-010', memberCode: 'HB-010', name: 'Hiba Rasheed', mobile: '9847001010', teamName: 'Malabar Titans', place: 'Tirur', uplineId: 'hb-005', uplineBranch: 1, remarks: 'Branch 1 champion', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-08T15:00:00.000Z' },
  { id: 'hb-011', memberCode: 'HB-011', name: 'Kiran Thomas', mobile: '9847001011', teamName: 'Malabar Titans', place: 'Palakkad', uplineId: 'hb-005', uplineBranch: 2, remarks: 'New distributor onboarding', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-12T16:20:00.000Z' },
  { id: 'hb-012', memberCode: 'HB-012', name: 'Meera Krishnan', mobile: '9847001012', teamName: 'Cochin Pioneers', place: 'Aluva', uplineId: 'hb-006', uplineBranch: 1, remarks: 'Fast-start qualifier', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-19T11:10:00.000Z' },
  { id: 'hb-013', memberCode: 'HB-013', name: 'Salman Farooq', mobile: '9847001013', teamName: 'Cochin Pioneers', place: 'Kottayam', uplineId: 'hb-006', uplineBranch: 2, remarks: 'Monthly repeat BV member', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-10-24T13:45:00.000Z' },
  { id: 'hb-014', memberCode: 'HB-014', name: 'Ananya Sreedhar', mobile: '9847001014', teamName: 'Trivandrum Wave', place: 'Trivandrum', uplineId: 'hb-007', uplineBranch: 1, remarks: 'Leading south zone team', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-11-02T09:00:00.000Z' },
  { id: 'hb-015', memberCode: 'HB-015', name: 'Imran Siddiq', mobile: '9847001015', teamName: 'Trivandrum Wave', place: 'Kollam', uplineId: 'hb-007', uplineBranch: 2, remarks: 'Joined under Arjun Branch 2', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-11-10T10:30:00.000Z' },
  { id: 'hb-016', memberCode: 'HB-016', name: 'Lakshmi Pradeep', mobile: '9847001016', teamName: 'Calicut Achievers', place: 'Vadakara', uplineId: 'hb-008', uplineBranch: 1, remarks: 'Branch 1 contributor', pinCode: DEFAULT_USER_PASSWORD, createdAt: '2026-11-18T14:20:00.000Z' },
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
  let members: Member[] = [];
  for (const raw of RAW_MEMBERS) {
    const chain = buildAncestorChain(members, raw.uplineId);
    members.push({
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
      personalBv: 0,
      branch1TotalBv: 0,
      branch2TotalBv: 0,
      branch1ActiveBv: 0,
      branch2ActiveBv: 0,
      totalPaidIncome: 0,
      rankLevel: 0,
      rankName: 'Starter',
      remarks: raw.remarks,
      pinCode: raw.pinCode,
      createdAt: raw.createdAt,
      updatedAt: raw.createdAt,
    });
  }

  const purchaseSeeds: Array<{ memberId: string; productId: string; qty: number; date: string; notes: string }> = [
    { memberId: 'hb-001', productId: 'prod-1', qty: 2, date: '2026-11-19T09:30:00.000Z', notes: 'Main ID self-purchase (personal use)' },
    { memberId: 'hb-001', productId: 'prod-3', qty: 1, date: '2026-12-06T10:15:00.000Z', notes: 'Main ID personal serum order' },
    { memberId: 'hb-008', productId: 'prod-5', qty: 4, date: '2026-11-20T10:00:00.000Z', notes: 'Opening kit order' },
    { memberId: 'hb-009', productId: 'prod-4', qty: 3, date: '2026-11-21T11:30:00.000Z', notes: 'Team demo stock' },
    { memberId: 'hb-010', productId: 'prod-3', qty: 3, date: '2026-11-22T14:00:00.000Z', notes: 'Skincare bundle' },
    { memberId: 'hb-011', productId: 'prod-1', qty: 3, date: '2026-11-24T15:10:00.000Z', notes: 'Monthly wellness' },
    { memberId: 'hb-016', productId: 'prod-4', qty: 2, date: '2026-11-25T16:00:00.000Z', notes: 'Home Care set' },
    { memberId: 'hb-012', productId: 'prod-5', qty: 4, date: '2026-11-26T09:40:00.000Z', notes: 'Starter pack bulk' },
    { memberId: 'hb-013', productId: 'prod-2', qty: 4, date: '2026-11-28T13:15:00.000Z', notes: 'Family immunity pack' },
    { memberId: 'hb-014', productId: 'prod-5', qty: 3, date: '2026-12-01T10:20:00.000Z', notes: 'Trivandrum launch' },
    { memberId: 'hb-015', productId: 'prod-3', qty: 2, date: '2026-12-03T12:05:00.000Z', notes: 'Serum order' },
    { memberId: 'hb-004', productId: 'prod-1', qty: 2, date: '2026-12-05T15:30:00.000Z', notes: 'Personal restock' },
    { memberId: 'hb-006', productId: 'prod-6', qty: 4, date: '2026-12-07T11:00:00.000Z', notes: 'Matcha repeat order' },
  ];

  const productMap = new Map(STARTER_PRODUCTS.map((p) => [p.id, p]));
  const purchases: Purchase[] = [];

  purchaseSeeds.forEach((seed, idx) => {
    const member = members.find((m) => m.id === seed.memberId)!;
    const product = productMap.get(seed.productId)!;
    const totalBv = product.bv * seed.qty;
    const totalPrice = product.price * seed.qty;

    purchases.push({
      id: `pur-${String(idx + 1).padStart(3, '0')}`,
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.name,
      ownerUid: '',
      ancestorUids: [],
      productId: product.id,
      productName: 'Main ID (Personal)',
      creditTarget: 'personal',
      quantity: seed.qty,
      unitPrice: product.price,
      unitBv: product.bv,
      totalPrice,
      totalBv,
      status: 'confirmed',
      notes: seed.notes,
      createdAt: seed.date,
      updatedAt: seed.date,
    });

    const applied = applyBvDeltaToTree(
      members,
      member.id,
      totalBv,
      STARTER_RANK_RULES,
      DEFAULT_SETTINGS.rankBasis,
      seed.date,
      'personal'
    );
    members = applied.updatedMembers;
  });

  // Sort purchases newest first
  purchases.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    members,
    products: STARTER_PRODUCTS,
    purchases,
    rankRules: STARTER_RANK_RULES,
    notices: STARTER_NOTICES,
    settlements: [],
    settings: DEFAULT_SETTINGS,
    subAdmins: [],
  };
}
