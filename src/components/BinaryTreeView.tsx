import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ChevronRight,
  GitBranch,
  GitCommitHorizontal,
  Plus,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { BranchNumber, Member } from '../types/business';
import { SearchableMemberSelect } from './SearchableMemberSelect';

interface BinaryTreeViewProps {
  allMembers: Member[];
  initialRootId: string;
  onSelectProfile: (member: Member) => void;
  onAddUnderMember: (uplineId: string, branch: BranchNumber) => void;
  onAddBvForMember?: (member: Member) => void;
  onUpdateBvForMember?: (member: Member) => void;
  onInsertBetween?: (targetChild: Member) => void;
}

interface TreeBranchNodeProps {
  node: Member;
  allMembers: Member[];
  depth: number;
  maxDepth: number;
  onFocus: (id: string) => void;
  onSelectProfile: (member: Member) => void;
  onAddUnderMember: (uplineId: string, branch: BranchNumber) => void;
  onAddBvForMember?: (member: Member) => void;
  onUpdateBvForMember?: (member: Member) => void;
  onInsertBetween?: (targetChild: Member) => void;
}

function TreeBranchNode({
  node,
  allMembers,
  depth,
  maxDepth,
  onFocus,
  onSelectProfile,
  onAddUnderMember,
  onAddBvForMember,
  onUpdateBvForMember,
  onInsertBetween,
}: TreeBranchNodeProps) {
  const b1Children = allMembers.filter(
    (m) => m.uplineId === node.id && m.uplineBranch === 1
  );
  const b2Children = allMembers.filter(
    (m) => m.uplineId === node.id && m.uplineBranch === 2
  );
  const totalDirect = b1Children.length + b2Children.length;

  return (
    <div className="space-y-2.5">
      <div className="p-3 bg-white border border-slate-200 rounded-lg hover:border-emerald-300 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-mono font-semibold text-emerald-700">
                {node.memberCode}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-600 font-medium truncate">
                {node.rankName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectProfile(node)}
              className="text-sm font-semibold text-slate-900 hover:text-emerald-700 truncate block mt-0.5 text-left"
            >
              {node.name}
            </button>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
              B1 {node.branch1TotalBv.toLocaleString('en-IN')} · B2{' '}
              {node.branch2TotalBv.toLocaleString('en-IN')} · P{' '}
              {node.personalBv.toLocaleString('en-IN')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onFocus(node.id)}
            title="Focus tree on this member"
            className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            Focus ({totalDirect})
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 truncate">{node.teamName}</span>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onAddBvForMember && (
              <button
                type="button"
                onClick={() => onAddBvForMember(node)}
                aria-label={`Add BV for ${node.name}`}
                className="px-2 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1 whitespace-nowrap"
              >
                <PlusCircle className="w-3 h-3 text-emerald-700" />
                Add BV
              </button>
            )}
            {onUpdateBvForMember && (
              <button
                type="button"
                onClick={() => onUpdateBvForMember(node)}
                aria-label={`Update BV for ${node.name}`}
                className="px-2 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3 h-3 text-emerald-700" />
                Update BV
              </button>
            )}
            {onInsertBetween && node.uplineId !== null && (
              <button
                type="button"
                onClick={() => onInsertBetween(node)}
                aria-label={`Insert member between upline and ${node.name}`}
                title="Insert a new member between upline and this member"
                className="px-2 py-1 font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded flex items-center gap-1 whitespace-nowrap"
              >
                <GitCommitHorizontal className="w-3 h-3" />
                Insert Between
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddUnderMember(node.id, 1)}
              className="px-2 py-1 font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded whitespace-nowrap"
            >
              + B1 ({b1Children.length})
            </button>
            <button
              type="button"
              onClick={() => onAddUnderMember(node.id, 2)}
              className="px-2 py-1 font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded whitespace-nowrap"
            >
              + B2 ({b2Children.length})
            </button>
          </div>
        </div>
      </div>

      {depth < maxDepth && totalDirect > 0 && (
        <div className="ml-3 pl-3 border-l-2 border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Branch 1 ({b1Children.length})
            </p>
            {b1Children.length === 0 ? (
              <button
                type="button"
                onClick={() => onAddUnderMember(node.id, 1)}
                className="w-full py-2 px-2.5 text-[11px] text-slate-500 border border-dashed border-slate-300 hover:border-emerald-400 hover:text-emerald-700 rounded-lg text-center"
              >
                + Add under B1
              </button>
            ) : (
              b1Children.map((child) => (
                <TreeBranchNode
                  key={child.id}
                  node={child}
                  allMembers={allMembers}
                  depth={depth + 1}
                  maxDepth={maxDepth}
                  onFocus={onFocus}
                  onSelectProfile={onSelectProfile}
                  onAddUnderMember={onAddUnderMember}
                  onAddBvForMember={onAddBvForMember}
                  onUpdateBvForMember={onUpdateBvForMember}
                  onInsertBetween={onInsertBetween}
                />
              ))
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-indigo-700 flex items-center gap-1">
              <ArrowDownRight className="w-3.5 h-3.5" />
              Branch 2 ({b2Children.length})
            </p>
            {b2Children.length === 0 ? (
              <button
                type="button"
                onClick={() => onAddUnderMember(node.id, 2)}
                className="w-full py-2 px-2.5 text-[11px] text-slate-500 border border-dashed border-slate-300 hover:border-indigo-400 hover:text-indigo-700 rounded-lg text-center"
              >
                + Add under B2
              </button>
            ) : (
              b2Children.map((child) => (
                <TreeBranchNode
                  key={child.id}
                  node={child}
                  allMembers={allMembers}
                  depth={depth + 1}
                  maxDepth={maxDepth}
                  onFocus={onFocus}
                  onSelectProfile={onSelectProfile}
                  onAddUnderMember={onAddUnderMember}
                  onAddBvForMember={onAddBvForMember}
                  onUpdateBvForMember={onUpdateBvForMember}
                  onInsertBetween={onInsertBetween}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function BinaryTreeView({
  allMembers,
  initialRootId,
  onSelectProfile,
  onAddUnderMember,
  onAddBvForMember,
  onUpdateBvForMember,
  onInsertBetween,
}: BinaryTreeViewProps) {
  const [focusId, setFocusId] = useState(initialRootId);

  const memberMap = useMemo(
    () => new Map(allMembers.map((m) => [m.id, m])),
    [allMembers]
  );

  const focusMember = memberMap.get(focusId) ?? memberMap.get(initialRootId) ?? allMembers[0];

  const topRoots = useMemo(
    () => allMembers.filter((m) => m.uplineId === null),
    [allMembers]
  );

  if (!focusMember) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 border border-slate-200 rounded-xl bg-white">
        No members in this branch yet.
      </div>
    );
  }

  const branch1Children = allMembers.filter(
    (m) => m.uplineId === focusMember.id && m.uplineBranch === 1
  );
  const branch2Children = allMembers.filter(
    (m) => m.uplineId === focusMember.id && m.uplineBranch === 2
  );

  // Build visible ancestor breadcrumb up to initialRootId (or nearest top root)
  const breadcrumbs: Member[] = [];
  let cursor: Member | undefined = focusMember;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    breadcrumbs.unshift(cursor);
    if (cursor.id === initialRootId || !cursor.uplineId) break;
    cursor = memberMap.get(cursor.uplineId);
  }

  return (
    <div className="space-y-6">
      {topRoots.length > 1 && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Organizations:</span>
          {topRoots.map((orgRoot) => {
            const active = breadcrumbs[0]?.id === orgRoot.id;
            return (
              <button
                key={orgRoot.id}
                type="button"
                onClick={() => setFocusId(orgRoot.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {orgRoot.name} ({orgRoot.memberCode})
              </button>
            );
          })}
        </div>
      )}

      {/* Top Tree Controls: Breadcrumb + Jump to Member */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <GitBranch className="w-4 h-4 text-emerald-700 shrink-0 mr-1" />
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.id}>
              {idx > 0 && <span className="text-slate-300">/</span>}
              <button
                type="button"
                onClick={() => setFocusId(crumb.id)}
                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                  crumb.id === focusMember.id
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {crumb.memberCode} · {crumb.name}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-[260px] flex-1 sm:flex-initial justify-end">
          <div className="w-full sm:w-72">
            <SearchableMemberSelect
              ariaLabel="Jump to member in tree"
              members={allMembers}
              value={focusMember.id}
              onChange={(nextId) => setFocusId(nextId)}
              searchPlaceholder="Type any letter, name, ID, phone..."
              compact
            />
          </div>
          {focusMember.id !== initialRootId && (
            <button
              type="button"
              onClick={() => setFocusId(initialRootId)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Top Root
            </button>
          )}
        </div>
      </div>

      {/* Focused Root Node + Visual Tree Connectors */}
      <div className="space-y-0">
        <div className="max-w-lg mx-auto bg-white border-2 border-emerald-600 rounded-xl p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-emerald-700">
                  {focusMember.memberCode}
                </span>
                {focusMember.uplineId === null && (
                  <span className="text-[11px] font-medium text-emerald-700">
                    · Main ID (Root)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelectProfile(focusMember)}
                className="text-base font-bold text-slate-900 hover:text-emerald-700 text-left mt-1"
              >
                {focusMember.name}
              </button>
              <p className="text-xs text-slate-500 mt-0.5">
                {focusMember.rankName} · {focusMember.teamName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAddBvForMember && (
                <button
                  type="button"
                  onClick={() => onAddBvForMember(focusMember)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Add BV
                </button>
              )}
              {onUpdateBvForMember && (
                <button
                  type="button"
                  onClick={() => onUpdateBvForMember(focusMember)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                  Update BV
                </button>
              )}
              {onInsertBetween && focusMember.uplineId && focusMember.id !== initialRootId && (
                <button
                  type="button"
                  onClick={() => onInsertBetween(focusMember)}
                  className="px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <GitCommitHorizontal className="w-3.5 h-3.5" />
                  Insert Between
                </button>
              )}
              {focusMember.uplineId && focusMember.id !== initialRootId && (
                <button
                  type="button"
                  onClick={() => setFocusId(focusMember.uplineId!)}
                  className="px-2.5 py-1.5 text-xs font-medium text-emerald-700 border border-emerald-200 hover:bg-emerald-50 rounded-lg whitespace-nowrap"
                >
                  Go Up
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-slate-500">Branch 1 BV</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {focusMember.branch1TotalBv.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Branch 2 BV</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {focusMember.branch2TotalBv.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Personal BV</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {focusMember.personalBv.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        {/* Visual Tree Stem & Split Connector */}
        <div className="hidden md:block max-w-3xl mx-auto">
          <div className="w-0.5 h-6 bg-slate-300 mx-auto" />
          <div className="grid grid-cols-2">
            <div className="border-t-2 border-l-2 border-slate-300 h-5 rounded-tl-lg" />
            <div className="border-t-2 border-r-2 border-slate-300 h-5 rounded-tr-lg" />
          </div>
        </div>
        <div className="md:hidden h-4" />

        {/* Two Branch Columns with Nested Sub-Tree Generations */}
        <div className="grid md:grid-cols-2 gap-6">
          {([
            {
              branch: 1 as const,
              label: 'Branch 1',
              children: branch1Children,
              accent: 'text-emerald-700',
              icon: <ArrowDownLeft className="w-4 h-4" />,
              btn: 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100',
            },
            {
              branch: 2 as const,
              label: 'Branch 2',
              children: branch2Children,
              accent: 'text-indigo-700',
              icon: <ArrowDownRight className="w-4 h-4" />,
              btn: 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100',
            },
          ]).map((col) => (
            <div
              key={col.branch}
              className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className={`text-sm font-semibold flex items-center gap-1.5 ${col.accent}`}>
                    {col.icon}
                    {col.label} ({col.children.length} direct)
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Active BV:{' '}
                    {(col.branch === 1
                      ? focusMember.branch1ActiveBv
                      : focusMember.branch2ActiveBv
                    ).toLocaleString('en-IN')}{' '}
                    · Total BV:{' '}
                    {(col.branch === 1
                      ? focusMember.branch1TotalBv
                      : focusMember.branch2TotalBv
                    ).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddUnderMember(focusMember.id, col.branch)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap ${col.btn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to B{col.branch}
                </button>
              </div>

              {col.children.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <Users className="w-5 h-5 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500">
                    No members added on {col.label} yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {col.children.map((child) => (
                    <TreeBranchNode
                      key={child.id}
                      node={child}
                      allMembers={allMembers}
                      depth={1}
                      maxDepth={2}
                      onFocus={(id) => setFocusId(id)}
                      onSelectProfile={onSelectProfile}
                      onAddUnderMember={onAddUnderMember}
                      onAddBvForMember={onAddBvForMember}
                      onUpdateBvForMember={onUpdateBvForMember}
                      onInsertBetween={onInsertBetween}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
