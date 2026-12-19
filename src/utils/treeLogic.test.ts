import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBvDeltaToTree,
  computePayoutPreview,
  computeRankForMember,
  filterAndPaginateMembers,
  findMemberForLogin,
  getDownlineMembers,
  hasMemberIdentifierMatch,
  isMemberInLeaderScope,
  isRootMemberIdentifier,
  settleWeeklyPayouts,
  verifyUserPassword,
  wouldCreateCycle,
} from './treeLogic';
import type { Member, RankRule } from '../types/business';

const NOW = '2026-12-10T10:00:00.000Z';

const sampleRanks: RankRule[] = [
  { id: 'r1', level: 1, name: 'Rank 1 — Bronze', minBv: 500, rewardNote: 'Welcome kit', updatedAt: NOW },
  { id: 'r2', level: 2, name: 'Rank 2 — Silver', minBv: 2000, rewardNote: 'Leadership pin', updatedAt: NOW },
  { id: 'r3', level: 3, name: 'Rank 3 — Gold', minBv: 5000, rewardNote: 'Retreat pass', updatedAt: NOW },
];

function makeMember(partial: Partial<Member> & { id: string }): Member {
  return {
    memberCode: partial.id.toUpperCase(),
    name: `Member ${partial.id}`,
    mobile: '9800000000',
    teamName: 'Core Team',
    uplineId: null,
    uplineBranch: 1,
    ancestorIds: [],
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
    remarks: '',
    pinCode: '1234',
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  };
}

test('computePayoutPreview calculates 12.5% on smaller branch and carries forward excess', () => {
  const res = computePayoutPreview(8000, 5000, 0.125);
  assert.equal(res.matchedBv, 5000);
  assert.equal(res.payoutAmount, 625);
  assert.equal(res.carryForwardBranch1, 3000);
  assert.equal(res.carryForwardBranch2, 0);
  assert.equal(res.strongerBranch, 1);
});

test('applyBvDeltaToTree propagates BV up through upline branch chains accurately', () => {
  // Root -> A (Root's Branch 1) -> C (A's Branch 1) and D (A's Branch 2)
  const root = makeMember({ id: 'root', uplineId: null, uplineBranch: 1 });
  const a = makeMember({ id: 'a', uplineId: 'root', uplineBranch: 1 });
  const c = makeMember({ id: 'c', uplineId: 'a', uplineBranch: 1 });
  const d = makeMember({ id: 'd', uplineId: 'a', uplineBranch: 2 });

  // D buys 600 BV -> A gets +600 on Branch 2, Root gets +600 on Branch 1 (because A is on Root's Branch 1)
  const step1 = applyBvDeltaToTree([root, a, c, d], 'd', 600, sampleRanks, 'total_network', NOW);
  const byId1 = new Map(step1.updatedMembers.map((m) => [m.id, m]));

  assert.equal(byId1.get('d')!.personalBv, 600);
  assert.equal(byId1.get('a')!.branch2TotalBv, 600);
  assert.equal(byId1.get('a')!.branch2ActiveBv, 600);
  assert.equal(byId1.get('a')!.branch1TotalBv, 0);
  assert.equal(byId1.get('root')!.branch1TotalBv, 600);
  assert.equal(byId1.get('root')!.branch2TotalBv, 0);
  assert.equal(byId1.get('root')!.rankLevel, 1);
});

test('rank never lowers automatically when BV is reduced or re-evaluated', () => {
  const leader = makeMember({
    id: 'l1',
    branch1TotalBv: 300,
    branch2TotalBv: 300,
    personalBv: 100,
    rankLevel: 2,
    rankName: 'Rank 2 — Silver',
  });
  const computed = computeRankForMember(leader, sampleRanks, 'weaker_branch');
  assert.equal(computed.rankLevel, 2);
  assert.equal(computed.rankName, 'Rank 2 — Silver');
});

test('settleWeeklyPayouts settles matched BV once and carries forward excess BV to next cycle', () => {
  const root = makeMember({
    id: 'root',
    branch1ActiveBv: 8000,
    branch2ActiveBv: 5000,
    branch1TotalBv: 8000,
    branch2TotalBv: 5000,
  });

  const settled = settleWeeklyPayouts([root], 'Week 1', 0.125, NOW);
  assert.equal(settled.settlements.length, 1);
  assert.equal(settled.settlements[0].payoutAmount, 625);
  assert.equal(settled.updatedMembers[0].branch1ActiveBv, 3000);
  assert.equal(settled.updatedMembers[0].branch2ActiveBv, 0);
  assert.equal(settled.updatedMembers[0].totalPaidIncome, 625);

  // Subsequent settlement with no new Branch 2 BV yields 0 settlements (excess remains carried forward)
  const secondRun = settleWeeklyPayouts(settled.updatedMembers, 'Week 2', 0.125, NOW);
  assert.equal(secondRun.settlements.length, 0);
  assert.equal(secondRun.updatedMembers[0].branch1ActiveBv, 3000);
});

test('downline discovery, cycle guard, and search/pagination work cleanly', () => {
  const root = makeMember({ id: 'hb-001', memberCode: 'HB-001', name: 'Swabeeh', mobile: '9847001122', rankLevel: 3, rankName: 'Rank 3' });
  const m2 = makeMember({ id: 'hb-002', memberCode: 'HB-002', name: 'Amina', mobile: '9847002233', uplineId: 'hb-001', uplineBranch: 1, rankLevel: 2, rankName: 'Rank 2' });
  const m3 = makeMember({ id: 'hb-003', memberCode: 'HB-003', name: 'Roshan', mobile: '9847003344', uplineId: 'hb-002', uplineBranch: 2, rankLevel: 1, rankName: 'Rank 1' });

  const list = [root, m2, m3];
  assert.equal(getDownlineMembers(list, 'hb-001').length, 2);
  assert.equal(wouldCreateCycle(list, 'hb-001', 'hb-003'), true);
  assert.equal(wouldCreateCycle(list, 'hb-003', 'hb-001'), false);

  const searchRes = filterAndPaginateMembers(list, {
    searchQuery: '9847002233',
    rankFilter: 'all',
    branchFilter: 'all',
    sortField: 'memberCode',
    sortDir: 'asc',
    page: 1,
    pageSize: 20,
  });
  assert.equal(searchRes.totalMatched, 1);
  assert.equal(searchRes.items[0].id, 'hb-002');

  const placeList = [
    makeMember({ id: 'p1', memberCode: 'HB-010', name: 'Riya', place: 'Kozhikode' }),
    makeMember({ id: 'p2', memberCode: 'HB-011', name: 'Nithin', place: 'Thrissur' }),
  ];
  const placeRes = filterAndPaginateMembers(placeList, {
    searchQuery: 'kozhikode',
    rankFilter: 'all',
    branchFilter: 'all',
    sortField: 'memberCode',
    sortDir: 'asc',
    page: 1,
    pageSize: 20,
  });
  assert.equal(placeRes.totalMatched, 1);
  assert.equal(placeRes.items[0].id, 'p1');
});

test('Main ID self-purchases credit personalBv only and do not count toward Branch 1 or Branch 2 BV', () => {
  const mainId = makeMember({
    id: 'hb-001',
    memberCode: 'HB-001',
    uplineId: null,
    branch1TotalBv: 8000,
    branch2TotalBv: 5000,
    branch1ActiveBv: 8000,
    branch2ActiveBv: 5000,
  });
  const res = applyBvDeltaToTree([mainId], 'hb-001', 1500, sampleRanks, 'weaker_branch', NOW);
  const updatedMain = res.updatedMembers[0];

  assert.equal(updatedMain.personalBv, 1500);
  assert.equal(updatedMain.branch1TotalBv, 8000);
  assert.equal(updatedMain.branch2TotalBv, 5000);
  assert.equal(updatedMain.branch1ActiveBv, 8000);
  assert.equal(updatedMain.branch2ActiveBv, 5000);
});

test('official 14-rank chart upgrades members across Bronze to ITC thresholds accurately', async () => {
  const { STARTER_RANK_RULES } = await import('./seedData');
  assert.equal(STARTER_RANK_RULES.length, 14);
  assert.equal(STARTER_RANK_RULES[0].name, 'BRONZE');
  assert.equal(STARTER_RANK_RULES[0].minBv, 10000);
  assert.equal(STARTER_RANK_RULES[3].name, 'RUBY');
  assert.equal(STARTER_RANK_RULES[3].minBv, 100000);
  assert.equal(STARTER_RANK_RULES[13].name, 'INTERNATIONAL TEAM COORDINATOR (ITC)');
  assert.equal(STARTER_RANK_RULES[13].minBv, 100000000);

  const belowBronze = makeMember({ id: 'm-0', branch1TotalBv: 15000, branch2TotalBv: 9500 });
  assert.equal(computeRankForMember(belowBronze, STARTER_RANK_RULES, 'weaker_branch').rankLevel, 0);

  const bronze = makeMember({ id: 'm-1', branch1TotalBv: 14000, branch2TotalBv: 10000 });
  const r1 = computeRankForMember(bronze, STARTER_RANK_RULES, 'weaker_branch');
  assert.equal(r1.rankLevel, 1);
  assert.equal(r1.rankName, 'BRONZE');

  const tc = makeMember({ id: 'm-6', branch1TotalBv: 300000, branch2TotalBv: 250000 });
  const r6 = computeRankForMember(tc, STARTER_RANK_RULES, 'weaker_branch');
  assert.equal(r6.rankLevel, 6);
  assert.equal(r6.rankName, 'TEAM COORDINATOR (TC)');

  const itc = makeMember({ id: 'm-14', branch1TotalBv: 120000000, branch2TotalBv: 100000000 });
  const r14 = computeRankForMember(itc, STARTER_RANK_RULES, 'weaker_branch');
  assert.equal(r14.rankLevel, 14);
  assert.equal(r14.rankName, 'INTERNATIONAL TEAM COORDINATOR (ITC)');
});

test('findMemberForLogin authenticates members by first name, ID, or mobile and excludes Main ID', () => {
  const root = makeMember({ id: 'hb-001', memberCode: 'HB-001', name: 'Swabeeh VM', mobile: '9847001001', pinCode: 'password' });
  const amina = makeMember({ id: 'hb-002', memberCode: 'HB-002', name: 'Amina Rahman', mobile: '9847001002', pinCode: 'password' });
  const faisal = makeMember({ id: 'hb-003', memberCode: 'HB-003', name: 'Faisal Kareem', mobile: '9847001003', pinCode: 'password' });
  const members = [root, amina, faisal];

  assert.equal(findMemberForLogin(members, 'amina', 'password', 'hb-001')?.id, 'hb-002');
  assert.equal(findMemberForLogin(members, 'FAISAL', 'password', 'hb-001')?.id, 'hb-003');
  assert.equal(findMemberForLogin(members, 'HB-002', 'password', 'hb-001')?.id, 'hb-002');
  assert.equal(findMemberForLogin(members, '9847001003', 'password', 'hb-001')?.id, 'hb-003');
  assert.equal(findMemberForLogin(members, 'amina', 'wrong', 'hb-001'), null);
  assert.equal(findMemberForLogin(members, 'swabeeh', 'password', 'hb-001'), null);

  assert.equal(hasMemberIdentifierMatch(members, 'amina', 'hb-001'), true);
  assert.equal(hasMemberIdentifierMatch(members, 'swabeeh', 'hb-001'), false);
});

test('isMemberInLeaderScope confines leader authority strictly to self and downline', () => {
  const root = makeMember({ id: 'hb-001', uplineId: null });
  const branch1Leader = makeMember({ id: 'hb-002', uplineId: 'hb-001', uplineBranch: 1 });
  const branch2Leader = makeMember({ id: 'hb-003', uplineId: 'hb-001', uplineBranch: 2 });
  const childUnderB1 = makeMember({ id: 'hb-004', uplineId: 'hb-002', uplineBranch: 1 });
  const members = [root, branch1Leader, branch2Leader, childUnderB1];

  assert.equal(isMemberInLeaderScope(members, 'hb-002', 'hb-002', true), true);
  assert.equal(isMemberInLeaderScope(members, 'hb-002', 'hb-002', false), false);
  assert.equal(isMemberInLeaderScope(members, 'hb-002', 'hb-004', false), true);
  assert.equal(isMemberInLeaderScope(members, 'hb-002', 'hb-003', true), false);
  assert.equal(isMemberInLeaderScope(members, 'hb-002', 'hb-001', true), false);
});

import {
  canViewWeeklyPayouts,
  computeInitialMemberBvAndRank,
  DEFAULT_USER_PASSWORD,
  getLeaderVolumeSummary,
  isAnyAdminRole,
  isSuperAdminRole,
  resolveAdminScopedMembers,
  resolveEffectiveAppName,
} from './treeLogic';

test('weekly payout visibility is restricted strictly to super_admin role', () => {
  assert.equal(canViewWeeklyPayouts('super_admin'), true);
  assert.equal(canViewWeeklyPayouts('admin'), false);
  assert.equal(canViewWeeklyPayouts('member'), false);
  assert.equal(canViewWeeklyPayouts(undefined), false);

  assert.equal(isSuperAdminRole('super_admin'), true);
  assert.equal(isSuperAdminRole('admin'), false);
  assert.equal(isAnyAdminRole('super_admin'), true);
  assert.equal(isAnyAdminRole('admin'), true);
  assert.equal(isAnyAdminRole('member'), false);

  const leader = makeMember({
    id: 'hb-002',
    branch1ActiveBv: 12000,
    branch2ActiveBv: 3600,
  });
  const summary = getLeaderVolumeSummary(leader, 7, 11);
  assert.equal(summary.matchedActiveBv, 3600);
  assert.equal(summary.downlineCount, 7);
  assert.equal(summary.confirmedTeamOrders, 11);
});

test('applyBvDeltaToTree credits Branch 1 or Branch 2 directly for self-purchases without needing downline members and rolls up uplines', () => {
  const root = makeMember({ id: 'hb-001', uplineId: null, uplineBranch: 1 });
  const amina = makeMember({ id: 'hb-002', uplineId: 'hb-001', uplineBranch: 1 });
  const faisal = makeMember({ id: 'hb-003', uplineId: 'hb-001', uplineBranch: 2 });

  // Amina purchases 1000 BV on her own Branch 2 with zero members under Branch 2
  const resB2 = applyBvDeltaToTree([root, amina, faisal], 'hb-002', 1000, sampleRanks, 'weaker_branch', NOW, 'branch2');
  const map1 = new Map(resB2.updatedMembers.map((m) => [m.id, m]));
  assert.equal(map1.get('hb-002')!.branch2TotalBv, 1000);
  assert.equal(map1.get('hb-002')!.branch2ActiveBv, 1000);
  assert.equal(map1.get('hb-002')!.personalBv, 0);
  // Rolls up to root's Branch 1 (since Amina sits on Root's Branch 1)
  assert.equal(map1.get('hb-001')!.branch1TotalBv, 1000);

  // Main ID purchases 700 BV on Main ID's own Branch 1 directly
  const resRootB1 = applyBvDeltaToTree(resB2.updatedMembers, 'hb-001', 700, sampleRanks, 'weaker_branch', NOW, 'branch1');
  const map2 = new Map(resRootB1.updatedMembers.map((m) => [m.id, m]));
  assert.equal(map2.get('hb-001')!.branch1TotalBv, 1700);
  assert.equal(map2.get('hb-001')!.branch1ActiveBv, 1700);

  // Reversal (e.g. BV Ledger edit/reject) subtracts accurately from target branch
  const resReverse = applyBvDeltaToTree(resRootB1.updatedMembers, 'hb-002', -1000, sampleRanks, 'weaker_branch', NOW, 'branch2');
  const map3 = new Map(resReverse.updatedMembers.map((m) => [m.id, m]));
  assert.equal(map3.get('hb-002')!.branch2TotalBv, 0);
  assert.equal(map3.get('hb-001')!.branch1TotalBv, 700);
});

test('computeInitialMemberBvAndRank initializes optional Main/B1/B2 BVs and rank when adding an existing member later', () => {
  const init = computeInitialMemberBvAndRank(
    { personalBv: 300, branch1Bv: 2500, branch2Bv: 2200 },
    sampleRanks,
    'weaker_branch'
  );
  assert.equal(init.personalBv, 300);
  assert.equal(init.branch1TotalBv, 2500);
  assert.equal(init.branch2TotalBv, 2200);
  assert.equal(init.branch1ActiveBv, 2500);
  assert.equal(init.branch2ActiveBv, 2200);
  assert.equal(init.rankLevel, 2);
  assert.equal(init.rankName, 'Rank 2 — Silver');
});

test('sub-admin scoping, default password BTEAM2015, and custom appName resolution work accurately', () => {
  assert.equal(DEFAULT_USER_PASSWORD, 'BTEAM2015');

  const root = makeMember({ id: 'hb-001', uplineId: null });
  const b1 = makeMember({ id: 'hb-002', uplineId: 'hb-001', uplineBranch: 1 });
  const b1Child = makeMember({ id: 'hb-004', uplineId: 'hb-002', uplineBranch: 1 });
  const b2 = makeMember({ id: 'hb-003', uplineId: 'hb-001', uplineBranch: 2 });
  const members = [root, b1, b1Child, b2];

  const scoped = resolveAdminScopedMembers(members, 'hb-002').map((m) => m.id);
  assert.deepEqual(scoped, ['hb-002', 'hb-004']);

  const subAdmins = [
    {
      id: 'adm-1',
      username: 'malabar_admin',
      displayName: 'Malabar Lead',
      password: DEFAULT_USER_PASSWORD,
      scopedMemberId: 'hb-002',
      appName: 'Malabar Network',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  // Super Admin sees global name
  assert.equal(
    resolveEffectiveAppName({ role: 'super_admin', subAdmins, members, globalAppName: 'Heebaws' }),
    'Heebaws'
  );
  // Delegated Admin sees their custom app name
  assert.equal(
    resolveEffectiveAppName({ role: 'admin', subAdminId: 'adm-1', subAdmins, members, globalAppName: 'Heebaws' }),
    'Malabar Network'
  );
  // Members placed under that delegated Admin's team see Malabar Network
  assert.equal(
    resolveEffectiveAppName({ role: 'member', memberId: 'hb-004', subAdmins, members, globalAppName: 'Heebaws' }),
    'Malabar Network'
  );
  // Unrelated branch falls back to global app name
  assert.equal(
    resolveEffectiveAppName({ role: 'member', memberId: 'hb-003', subAdmins, members, globalAppName: 'Heebaws' }),
    'Heebaws'
  );
});

test('verifyUserPassword, ID/phone login, and isRootMemberIdentifier handle BTEAM2015 and phone formatting', () => {
  assert.equal(verifyUserPassword(DEFAULT_USER_PASSWORD, 'BTEAM2015'), true);
  assert.equal(verifyUserPassword(DEFAULT_USER_PASSWORD, 'bteam2015'), true);
  assert.equal(verifyUserPassword(DEFAULT_USER_PASSWORD, 'BTEAM 2015'), true);
  assert.equal(verifyUserPassword(DEFAULT_USER_PASSWORD, 'Bteam 2015 '), true);
  assert.equal(verifyUserPassword(DEFAULT_USER_PASSWORD, 'password'), false);
  assert.equal(verifyUserPassword('MyPass99', 'MyPass99'), true);
  assert.equal(verifyUserPassword('MyPass99', 'mypass99'), false);

  const root = makeMember({ id: 'hb-001', memberCode: 'HB-001', name: 'Swabeeh VM (Main ID)', mobile: '9847001001', pinCode: DEFAULT_USER_PASSWORD });
  const amina = makeMember({ id: 'hb-002', memberCode: 'HB-002', name: 'Amina Rahman', mobile: '9847001002', pinCode: DEFAULT_USER_PASSWORD });
  const faisal = makeMember({ id: 'hb-003', memberCode: 'HB-003', name: 'Faisal Kareem', mobile: '98470-01003', pinCode: DEFAULT_USER_PASSWORD });
  const members = [root, amina, faisal];

  assert.equal(findMemberForLogin(members, 'HB-002', 'BTEAM2015', 'hb-001')?.id, 'hb-002');
  assert.equal(findMemberForLogin(members, '9847001002', 'BTEAM2015', 'hb-001')?.id, 'hb-002');
  assert.equal(findMemberForLogin(members, '98470 01003', 'bteam2015', 'hb-001')?.id, 'hb-003');
  assert.equal(findMemberForLogin(members, 'amina', 'BTEAM2015', 'hb-001')?.id, 'hb-002');
  assert.equal(isRootMemberIdentifier(members, 'swabeeh', 'hb-001'), true);
  assert.equal(isRootMemberIdentifier(members, 'HB-001', 'hb-001'), true);
  assert.equal(isRootMemberIdentifier(members, 'amina', 'hb-001'), false);
});

test('starter dataset seeds UMER OP at top and SADAKKATHULLA as User & Admin under UMER OP Branch 1', async () => {
  const { findSubAdminByIdentifier } = await import('./treeLogic');
  const { createStarterDataset } = await import('./seedData');
  const dataset = createStarterDataset();

  assert.equal(dataset.members.length, 2);
  assert.equal(dataset.purchases.length, 0);
  assert.equal(dataset.subAdmins.length, 2);
  assert.equal(dataset.settings.rootMemberId, 'none');

  // Verify no demo accounts remain
  assert.equal(dataset.members.some((m) => m.id === 'hb-001'), false);

  const umer = dataset.members.find((m) => m.id === '4244898836')!;
  assert.ok(umer);
  assert.equal(umer.memberCode, '4244898836');
  assert.equal(umer.name, 'UMER OP');
  assert.equal(umer.place, 'PANNUR');
  assert.equal(umer.mobile, '9947311511');
  assert.equal(umer.personalBv, 146437);
  assert.equal(umer.branch1TotalBv, 57257359);
  assert.equal(umer.branch2TotalBv, 79692554);
  assert.equal(umer.uplineId, null);
  assert.equal(umer.pinCode, 'BTEAM2015');

  const sada = dataset.members.find((m) => m.id === '4281071719')!;
  assert.ok(sada);
  assert.equal(sada.memberCode, '4281071719');
  assert.equal(sada.name, 'SADAKKATHULLA');
  assert.equal(sada.place, 'PANNUR');
  assert.equal(sada.mobile, '9061921511');
  assert.equal(sada.personalBv, 19500);
  assert.equal(sada.branch1TotalBv, 1268549);
  assert.equal(sada.branch2TotalBv, 1020150);
  assert.equal(sada.uplineId, '4244898836');
  assert.equal(sada.uplineBranch, 1);
  assert.deepEqual(sada.ancestorIds, ['4244898836']);
  assert.equal(sada.pinCode, 'BTEAM2015');

  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '4244898836')?.id, 'adm-umer-op');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '9947311511')?.id, 'adm-umer-op');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '4281071719')?.id, 'adm-sadakkathulla');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '9061921511')?.id, 'adm-sadakkathulla');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '90619 21511')?.id, 'adm-sadakkathulla');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, 'SADAKKATHULLA')?.id, 'adm-sadakkathulla');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, 'SADAKATHULLA')?.id, 'adm-sadakkathulla');
  assert.equal(findMemberForLogin(dataset.members, 'SADAKATHULLA', 'BTEAM2015')?.id, '4281071719');
  assert.equal(findSubAdminByIdentifier(dataset.subAdmins, dataset.members, '4281071719')?.scopedMemberId, '4281071719');
});

test('BV under SADAKKATHULLA downline credits both SADAKKATHULLA and UMER OP Branch 1 while isolating unrelated orgs', async () => {
  const { createStarterDataset } = await import('./seedData');
  const dataset = createStarterDataset();

  const downlineMember = makeMember({
    id: 'sada-dl-1',
    memberCode: 'SDL-001',
    name: 'Downline Under Sadak',
    uplineId: '4281071719',
    uplineBranch: 2,
    ancestorIds: ['4281071719', '4244898836'],
  });

  const independentOrg = makeMember({
    id: 'ind-900',
    memberCode: 'IND-900',
    name: 'Independent Org',
    uplineId: null,
    uplineBranch: 1,
  });

  const combined = [...dataset.members, downlineMember, independentOrg];

  const sadaScopeIds = resolveAdminScopedMembers(combined, '4281071719').map((m) => m.id);
  assert.deepEqual(sadaScopeIds, ['4281071719', 'sada-dl-1']);

  const umerScopeIds = resolveAdminScopedMembers(combined, '4244898836').map((m) => m.id);
  assert.deepEqual(umerScopeIds, ['4244898836', '4281071719', 'sada-dl-1']);

  const indScopeIds = resolveAdminScopedMembers(combined, 'ind-900').map((m) => m.id);
  assert.deepEqual(indScopeIds, ['ind-900']);

  // Downline purchase under SADAKKATHULLA Branch 2 credits SADAKKATHULLA Branch 2 AND UMER OP Branch 1
  const deltaRes = applyBvDeltaToTree(combined, 'sada-dl-1', 1000, dataset.rankRules, 'weaker_branch', NOW, 'personal');
  const afterMap = new Map(deltaRes.updatedMembers.map((m) => [m.id, m]));
  assert.equal(afterMap.get('sada-dl-1')!.personalBv, 1000);
  assert.equal(afterMap.get('4281071719')!.branch2TotalBv, 1020150 + 1000);
  assert.equal(afterMap.get('4281071719')!.branch1TotalBv, 1268549);
  assert.equal(afterMap.get('4244898836')!.branch1TotalBv, 57257359 + 1000);
  assert.equal(afterMap.get('4244898836')!.branch2TotalBv, 79692554);
  assert.equal(afterMap.get('ind-900')!.branch1TotalBv, 0);
});

test('computeBranchVolumeSummary reports matched and difference BV only, and starter notices contain no payout language', async () => {
  const { computeBranchVolumeSummary } = await import('./treeLogic');
  const { STARTER_NOTICES } = await import('./seedData');

  const summary = computeBranchVolumeSummary(8000, 5000);
  assert.equal(summary.matchedBv, 5000);
  assert.equal(summary.differenceBv, 3000);
  assert.equal(summary.carryForwardBranch1, 3000);
  assert.equal(summary.carryForwardBranch2, 0);
  assert.equal(summary.strongerBranch, 1);

  for (const notice of STARTER_NOTICES) {
    assert.notEqual(notice.category, 'Payout');
    assert.equal(/payout|12\.5%|paid income/i.test(`${notice.title} ${notice.body}`), false);
  }
});

test('filterMembersBySearch matches single letters or words across name, ID, phone, and place', async () => {
  const { filterMembersBySearch } = await import('./treeLogic');
  const members = [
    makeMember({ id: 'u1', memberCode: '4244898836', name: 'UMER OP', mobile: '9947311511', place: 'PANNUR' }),
    makeMember({ id: 's1', memberCode: '4281071719', name: 'SADAKKATHULLA', mobile: '9061921511', place: 'PANNUR' }),
    makeMember({ id: 'a1', memberCode: '5001001001', name: 'ANSAR K', mobile: '9847009999', place: 'KOZHIKODE' }),
  ];

  // Single letter "s" matches SADAKKATHULLA first (startsWith) then ANSAR K (contains)
  const sMatches = filterMembersBySearch(members, 's');
  assert.deepEqual(sMatches.map((m) => m.id), ['s1', 'a1']);

  // Single letter "u" matches UMER OP first (startsWith) then SADAKKATHULLA (contains)
  const uMatches = filterMembersBySearch(members, 'u');
  assert.deepEqual(uMatches.map((m) => m.id), ['u1', 's1']);

  // Partial word & place search
  assert.deepEqual(filterMembersBySearch(members, 'sadak').map((m) => m.id), ['s1']);
  assert.deepEqual(filterMembersBySearch(members, 'kozh').map((m) => m.id), ['a1']);
  assert.deepEqual(filterMembersBySearch(members, '9947').map((m) => m.id), ['u1']);
  assert.deepEqual(filterMembersBySearch(members, '4281').map((m) => m.id), ['s1']);
});

test('insertMemberBetween places new member A between U and B and rebuilds descendant ancestor chains', async () => {
  const { insertMemberBetween } = await import('./treeLogic');
  const umer = makeMember({
    id: 'umer',
    memberCode: '4244898836',
    name: 'UMER OP',
    uplineId: null,
    uplineBranch: 1,
    branch1TotalBv: 50000,
    branch1ActiveBv: 50000,
  });
  const sada = makeMember({
    id: 'sada',
    memberCode: '4281071719',
    name: 'SADAKKATHULLA',
    uplineId: 'umer',
    uplineBranch: 1,
    ancestorIds: ['umer'],
    personalBv: 2000,
    branch1TotalBv: 10000,
    branch2TotalBv: 5000,
    branch1ActiveBv: 10000,
    branch2ActiveBv: 5000,
  });
  const child = makeMember({
    id: 'child-1',
    memberCode: 'C-001',
    name: 'Grandchild',
    uplineId: 'sada',
    uplineBranch: 2,
    ancestorIds: ['sada', 'umer'],
  });
  const newMid = makeMember({
    id: 'mid-a',
    memberCode: 'MID-100',
    name: 'Inserted Leader A',
    uplineId: 'umer',
    uplineBranch: 1,
  });

  // Cannot insert above root
  const rootErr = insertMemberBetween([umer, sada, child], {
    targetChildId: 'umer',
    newMember: newMid,
    childBranchOnNew: 1,
    rankRules: sampleRanks,
    rankBasis: 'weaker_branch',
    nowIso: NOW,
  });
  assert.equal(rootErr.ok, false);

  // Insert MID-100 between UMER OP and SADAKKATHULLA on branch 2 with BV carry ON
  const res = insertMemberBetween([umer, sada, child], {
    targetChildId: 'sada',
    newMember: newMid,
    childBranchOnNew: 2,
    carrySubtreeBvToNewBranch: true,
    rankRules: sampleRanks,
    rankBasis: 'weaker_branch',
    nowIso: NOW,
  });
  assert.equal(res.ok, true);

  const byId = new Map(res.updatedMembers.map((m) => [m.id, m]));
  // UMER OP totals untouched (no double count)
  assert.equal(byId.get('umer')!.branch1TotalBv, 50000);
  // A sits under UMER OP Branch 1 with subtree BV carried onto Branch 2
  assert.equal(byId.get('mid-a')!.uplineId, 'umer');
  assert.equal(byId.get('mid-a')!.uplineBranch, 1);
  assert.deepEqual(byId.get('mid-a')!.ancestorIds, ['umer']);
  assert.equal(byId.get('mid-a')!.branch2TotalBv, 17000);
  assert.equal(byId.get('mid-a')!.branch1TotalBv, 0);
  // SADAKKATHULLA re-parented under A Branch 2
  assert.equal(byId.get('sada')!.uplineId, 'mid-a');
  assert.equal(byId.get('sada')!.uplineBranch, 2);
  assert.deepEqual(byId.get('sada')!.ancestorIds, ['mid-a', 'umer']);
  // Grandchild ancestor chain rebuilt cleanly
  assert.deepEqual(byId.get('child-1')!.ancestorIds, ['sada', 'mid-a', 'umer']);
});

test('updateMemberBvDirect updates self/downline BV with optional upline propagation and upward-only rank', async () => {
  const { updateMemberBvDirect } = await import('./treeLogic');
  const umer = makeMember({
    id: 'umer',
    uplineId: null,
    uplineBranch: 1,
    branch1TotalBv: 10000,
    branch1ActiveBv: 10000,
    branch2TotalBv: 8000,
    branch2ActiveBv: 8000,
    rankLevel: 3,
    rankName: 'Rank 3 — Gold',
  });
  const sada = makeMember({
    id: 'sada',
    uplineId: 'umer',
    uplineBranch: 1,
    personalBv: 1000,
    branch1TotalBv: 3000,
    branch1ActiveBv: 3000,
    branch2TotalBv: 2000,
    branch2ActiveBv: 2000,
    rankLevel: 2,
    rankName: 'Rank 2 — Silver',
  });

  // With upline propagation ON: increase B1 by +1500, decrease Personal by -500 => net +1000 to UMER B1
  const res1 = updateMemberBvDirect([umer, sada], {
    memberId: 'sada',
    personalBv: 500,
    branch1TotalBv: 4500,
    branch2TotalBv: 2000,
    propagateDiffToUplines: true,
    rankRules: sampleRanks,
    rankBasis: 'weaker_branch',
    nowIso: NOW,
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.deltas.netTotalDelta, 1000);
  const map1 = new Map(res1.updatedMembers.map((m) => [m.id, m]));
  assert.equal(map1.get('sada')!.personalBv, 500);
  assert.equal(map1.get('sada')!.branch1TotalBv, 4500);
  assert.equal(map1.get('sada')!.branch1ActiveBv, 4500);
  assert.equal(map1.get('umer')!.branch1TotalBv, 11000);
  assert.equal(map1.get('umer')!.branch1ActiveBv, 11000);

  // With upline propagation OFF and lowered BV: rank does NOT drop below Rank 2
  const res2 = updateMemberBvDirect(res1.updatedMembers, {
    memberId: 'sada',
    personalBv: 100,
    branch1TotalBv: 200,
    branch2TotalBv: 100,
    propagateDiffToUplines: false,
    rankRules: sampleRanks,
    rankBasis: 'weaker_branch',
    nowIso: NOW,
  });
  assert.equal(res2.ok, true);
  const map2 = new Map(res2.updatedMembers.map((m) => [m.id, m]));
  assert.equal(map2.get('sada')!.branch1TotalBv, 200);
  assert.equal(map2.get('sada')!.rankLevel, 2);
  assert.equal(map2.get('umer')!.branch1TotalBv, 11000);

  // Rejects negative BV
  const bad = updateMemberBvDirect([umer, sada], {
    memberId: 'sada',
    personalBv: -10,
    branch1TotalBv: 0,
    branch2TotalBv: 0,
    rankRules: sampleRanks,
    rankBasis: 'weaker_branch',
    nowIso: NOW,
  });
  assert.equal(bad.ok, false);
});

test('mergeWorkspaceData preserves friend uploads and existing records without data loss', async () => {
  const { createBackupFile, mergeWorkspaceData, parseBackupFileJson } = await import('./workspaceSync');
  const { createStarterDataset } = await import('./seedData');
  const base = createStarterDataset();

  const friendNewMember = makeMember({
    id: 'fr-001',
    memberCode: '9988776655',
    name: 'Friend Uploaded Leader',
    mobile: '9876543210',
    place: 'KANNUR',
    uplineId: '4281071719',
    uplineBranch: 1,
    updatedAt: '2026-12-18T12:00:00.000Z',
  });
  const updatedSada = {
    ...base.members.find((m) => m.id === '4281071719')!,
    personalBv: 25000,
    updatedAt: '2026-12-18T12:05:00.000Z',
  };

  const backup = createBackupFile(
    { ...base, members: [base.members[0], updatedSada, friendNewMember] },
    'local'
  );
  const parsed = parseBackupFileJson(JSON.stringify(backup));
  assert.equal(parsed.ok, true);
  assert.ok(parsed.payload);

  const mergedRes = mergeWorkspaceData(base, parsed.payload!);
  assert.equal(mergedRes.stats.membersAdded, 1);
  assert.equal(mergedRes.stats.membersUpdated, 1);
  assert.equal(mergedRes.merged.members.length, 3);
  assert.ok(mergedRes.merged.members.find((m) => m.id === 'fr-001'));
  assert.equal(mergedRes.merged.members.find((m) => m.id === '4281071719')!.personalBv, 25000);
  assert.deepEqual(
    mergedRes.merged.members.find((m) => m.id === 'fr-001')!.ancestorIds,
    ['4281071719', '4244898836']
  );

  // Invalid JSON safely rejected
  assert.equal(parseBackupFileJson('{not-json').ok, false);
  assert.equal(parseBackupFileJson('{"members":[]}').ok, false);
});

test('countUnsyncedLocalMembers detects new and newer local records without deleting anything', async () => {
  const { countUnsyncedLocalMembers } = await import('./workspaceSync');
  const cloudMembers = [
    makeMember({
      id: 'm1',
      memberCode: '4244898836',
      name: 'UMER OP',
      uplineId: null,
      updatedAt: '2026-12-18T10:00:00.000Z',
    }),
  ];
  const localMembers = [
    makeMember({
      id: 'm1',
      memberCode: '4244898836',
      name: 'UMER OP',
      uplineId: null,
      updatedAt: '2026-12-18T10:00:00.000Z',
    }),
    makeMember({
      id: 'm2',
      memberCode: '4281071719',
      name: 'SADAKKATHULLA',
      uplineId: 'm1',
      updatedAt: '2026-12-18T11:00:00.000Z',
    }),
  ];
  assert.equal(countUnsyncedLocalMembers(cloudMembers, localMembers), 1);

  const newerLocal = [
    { ...localMembers[0], updatedAt: '2026-12-18T12:00:00.000Z' },
    localMembers[1],
  ];
  assert.equal(countUnsyncedLocalMembers(cloudMembers, newerLocal), 2);
  assert.equal(countUnsyncedLocalMembers(localMembers, localMembers), 0);
});

test('mergeWorkspaceData and countUnsyncedLocalMembers skip legacy demo accounts', async () => {
  const { createStarterDataset } = await import('./seedData');
  const { countLegacyDemoRecords, countUnsyncedLocalMembers, mergeWorkspaceData } = await import(
    './workspaceSync'
  );
  const base = createStarterDataset();
  const demoMember = makeMember({
    id: 'hb-001',
    memberCode: 'HB-001',
    name: 'Legacy Demo',
    uplineId: null,
  });
  const realFriendMember = makeMember({
    id: '9988776655',
    memberCode: '9988776655',
    name: 'Real Added Member',
    uplineId: '4281071719',
    uplineBranch: 1,
  });

  assert.equal(countLegacyDemoRecords([demoMember, ...base.members], []), 1);
  assert.equal(countUnsyncedLocalMembers(base.members, [demoMember, realFriendMember]), 1);

  const res = mergeWorkspaceData(base, {
    members: [demoMember, realFriendMember],
    purchases: [
      {
        id: 'pur-001',
        memberId: 'hb-001',
        memberCode: 'HB-001',
        memberName: 'Legacy Demo',
        ownerUid: '',
        ancestorUids: [],
        productId: 'prod-1',
        productName: 'Old Demo',
        creditTarget: 'personal',
        quantity: 1,
        unitPrice: 100,
        unitBv: 100,
        totalPrice: 100,
        totalBv: 100,
        status: 'confirmed',
        notes: '',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
  });

  assert.equal(res.merged.members.some((m) => m.id === 'hb-001'), false);
  assert.equal(res.merged.purchases.some((p) => p.id === 'pur-001'), false);
  assert.equal(res.merged.members.some((m) => m.id === '9988776655'), true);
});




