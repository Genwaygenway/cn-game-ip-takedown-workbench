import React from 'react';
import {
  OPERATION_STATUS_LABELS,
  PLATFORM_STATUS_LABELS,
  ROUTE_STRATEGY_LABELS,
  SUBMISSION_STATUS_LABELS,
  TARGET_OBSERVATION_LABELS,
  VERIFICATION_STATUS_LABELS,
  type OperationStatus,
  type PlatformStatus,
  type RouteStrategy,
  type SubmissionStatus,
  type TargetObservationStatus,
  type VerificationStatus,
} from '../../shared/types';

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<VerificationStatus, string> = {
    VERIFIED_OFFICIAL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    OFFICIAL_GENERAL_REVIEW_NEEDED: 'bg-amber-50 text-amber-800 border-amber-200',
    CONFLICT_REVIEW: 'bg-orange-50 text-orange-800 border-orange-200',
    PENDING_VERIFICATION: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[status] || styles.PENDING_VERIFICATION}`}>
      {VERIFICATION_STATUS_LABELS[status] || status}
    </span>
  );
}

export function StrategyBadge({ strategy }: { strategy: RouteStrategy }) {
  const styles: Record<RouteStrategy, string> = {
    EMAIL_ONLY: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    EMAIL_WITH_CC: 'bg-violet-50 text-violet-700 border-violet-200',
    EMAIL_ALTERNATIVE: 'bg-blue-50 text-blue-700 border-blue-200',
    PORTAL_ONLY: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    PORTAL_PRIMARY_EMAIL_CONDITIONAL: 'bg-teal-50 text-teal-800 border-teal-200',
    DUAL_CHANNEL: 'bg-sky-50 text-sky-800 border-sky-200',
    UNAVAILABLE_PENDING: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[strategy] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
      {ROUTE_STRATEGY_LABELS[strategy] || strategy}
    </span>
  );
}

export function OperationBadge({ status }: { status: OperationStatus }) {
  if (status === 'ACTIVE') return null;
  const style =
    status === 'HISTORICAL'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${style}`}>
      {OPERATION_STATUS_LABELS[status] || status}
    </span>
  );
}

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const styles: Record<SubmissionStatus, string> = {
    DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
    READY_FOR_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
    APPROVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    QUEUED: 'bg-blue-50 text-blue-700 border-blue-200',
    SENDING: 'bg-blue-100 text-blue-800 border-blue-300',
    SENT_ACCEPTED_BY_SMTP: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PORTAL_SUBMITTED: 'bg-teal-50 text-teal-700 border-teal-200',
    FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
    UNCERTAIN: 'bg-red-100 text-red-800 border-red-300 font-semibold',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[status] || styles.DRAFT}`}>
      {SUBMISSION_STATUS_LABELS[status] || status}
    </span>
  );
}

export function PlatformStatusBadge({ status }: { status: PlatformStatus }) {
  const styles: Record<PlatformStatus, string> = {
    NOT_SUBMITTED: 'bg-slate-100 text-slate-600 border-slate-200',
    SUBMITTED_PENDING_ACCEPTANCE: 'bg-sky-50 text-sky-700 border-sky-200',
    ACCEPTED: 'bg-blue-50 text-blue-700 border-blue-200',
    SUPPLEMENT_REQUIRED: 'bg-amber-100 text-amber-900 border-amber-300',
    COUNTER_NOTICE_RECEIVED: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
    ACTION_TAKEN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
    WITHDRAWN: 'bg-slate-100 text-slate-500 border-slate-200',
    ESCALATED_LEGAL: 'bg-purple-50 text-purple-800 border-purple-200',
    CLOSED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[status] || styles.NOT_SUBMITTED}`}>
      {PLATFORM_STATUS_LABELS[status] || status}
    </span>
  );
}

export function ObservationBadge({ status }: { status: TargetObservationStatus }) {
  const styles: Record<TargetObservationStatus, string> = {
    ONLINE_CONFIRMED: 'bg-rose-50 text-rose-700 border-rose-200',
    TEMPORARILY_UNAVAILABLE_404: 'bg-amber-50 text-amber-800 border-amber-200',
    REMOVED_VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    RECTIFIED_VERIFIED: 'bg-teal-50 text-teal-700 border-teal-200',
    STILL_ONLINE: 'bg-red-100 text-red-800 border-red-300',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[status] || styles.ONLINE_CONFIRMED}`}>
      {TARGET_OBSERVATION_LABELS[status] || status}
    </span>
  );
}
