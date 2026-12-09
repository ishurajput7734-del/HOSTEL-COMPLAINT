import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wrench,
  RotateCcw,
  Lock,
  FileSearch,
  UserCheck,
} from 'lucide-react';
import type { ComplaintPriority, ComplaintStatus } from '../types/hostelcare';

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  const config: Record<
    ComplaintStatus,
    { text: string; colorClass: string; Icon: typeof Clock }
  > = {
    Submitted: {
      text: 'Submitted',
      colorClass: 'text-[#A8430C] bg-[#FFF9F3] border-[#E8DCCF]',
      Icon: Clock,
    },
    'Under Review': {
      text: 'Under Review',
      colorClass: 'text-[#A16207] bg-[#FEFCE8] border-[#FDE68A]',
      Icon: FileSearch,
    },
    Assigned: {
      text: 'Assigned',
      colorClass: 'text-[#A8430C] bg-[#FCEBD9] border-[#E8DCCF]',
      Icon: UserCheck,
    },
    'In Progress': {
      text: 'In Progress',
      colorClass: 'text-[#A16207] bg-[#FEFCE8] border-[#FDE68A]',
      Icon: Wrench,
    },
    Resolved: {
      text: 'Resolved',
      colorClass: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
      Icon: CheckCircle2,
    },
    Closed: {
      text: 'Closed',
      colorClass: 'text-[#31251D] bg-[#F8FAFC] border-[#CBD5E1]',
      Icon: Lock,
    },
    Reopened: {
      text: 'Reopened',
      colorClass: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]',
      Icon: RotateCcw,
    },
  };

  const { text, colorClass, Icon } = config[status] || config.Submitted;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border whitespace-nowrap shrink-0 ${colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {text}
    </span>
  );
}

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  if (priority === 'Urgent') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        Urgent
      </span>
    );
  }
  if (priority === 'Important') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A16207] whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        Important
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-[#64748B] whitespace-nowrap shrink-0">
      Normal
    </span>
  );
}
