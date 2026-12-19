export type BranchNumber = 1 | 2;

export type RankBasis = 'weaker_branch' | 'total_network' | 'personal_plus_team';

export interface Member {
  id: string;
  memberCode: string;
  name: string;
  mobile: string;
  teamName: string;
  place?: string;
  uplineId: string | null;
  uplineBranch: BranchNumber;
  ancestorIds: string[];
  ancestorUids: string[];
  ownerUid: string;
  personalBv: number;
  branch1TotalBv: number;
  branch2TotalBv: number;
  branch1ActiveBv: number;
  branch2ActiveBv: number;
  totalPaidIncome: number;
  rankLevel: number;
  rankName: string;
  remarks: string;
  pinCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  bv: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseStatus = 'confirmed' | 'rejected';

export type BvCreditTarget = 'personal' | 'branch1' | 'branch2';

export interface Purchase {
  id: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  ownerUid: string;
  ancestorUids: string[];
  productId: string;
  productName: string;
  creditTarget?: BvCreditTarget;
  quantity: number;
  unitPrice: number;
  unitBv: number;
  totalPrice: number;
  totalBv: number;
  status: PurchaseStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubAdmin {
  id: string;
  username: string;
  displayName: string;
  password: string;
  scopedMemberId: string | null;
  appName: string;
  createdAt: string;
  updatedAt: string;
}

export interface RankRule {
  id: string;
  level: number;
  name: string;
  minBv: number;
  rewardNote: string;
  updatedAt: string;
}

export type NoticeCategory = 'Announcement' | 'Poster' | 'BV Update' | 'Rank' | 'Payout';

export interface Notice {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  posterUrl: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  id: string;
  cycleLabel: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  ownerUid: string;
  branch1Before: number;
  branch2Before: number;
  matchedBv: number;
  payoutRate: number;
  payoutAmount: number;
  carryForwardBranch1: number;
  carryForwardBranch2: number;
  createdAt: string;
}

export interface BusinessSettings {
  id: string;
  rootMemberId: string;
  appName?: string;
  payoutRate: number;
  rankBasis: RankBasis;
  currencySymbol: string;
  updatedAt: string;
}

export interface PayoutPreview {
  matchedBv: number;
  payoutAmount: number;
  carryForwardBranch1: number;
  carryForwardBranch2: number;
  strongerBranch: 1 | 2 | 0;
}

export interface CloudAdminRecord {
  uid: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface CloudAccessRequest {
  uid: string;
  email: string;
  name: string;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

export type PortalRole = 'super_admin' | 'admin' | 'member';

export interface ActiveSession {
  mode: 'cloud' | 'demo';
  role: PortalRole;
  memberId: string | null;
  subAdminId?: string | null;
  scopedMemberId?: string | null;
  displayName: string;
  email: string | null;
  uid: string | null;
}
