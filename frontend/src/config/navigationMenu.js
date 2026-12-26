import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  Fuel,
  Settings,
  Timer,
  Users,
  Wrench,
} from 'lucide-react';
import { ROLES } from './roles';

export const DASHBOARD_NAVIGATION = [
  {
    id: 'directory',
    label: 'Directory',
    items: [
      {
        title: 'Farmers',
        description: 'Manage registered farmers, villages, and land details.',
        icon: Users,
        href: '/farmers',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      {
        title: 'Bookings',
        description: 'Review equipment rental requests and allocations.',
        icon: ClipboardList,
        href: '/bookings',
        roleLabels: {
          [ROLES.OPERATOR]: 'Assigned Jobs',
          [ROLES.FARMER]: 'My Bookings',
        },
      },
      {
        title: 'Schedule',
        description: 'Coordinate daily and weekly job dispatch.',
        icon: CalendarDays,
        href: '/schedule',
      },
      {
        title: 'Work Tracking',
        description: 'Track field hours, acres covered, and task progress.',
        icon: Timer,
        href: '/work-tracking',
        roleLabels: {
          [ROLES.FARMER]: 'Work Confirmations',
        },
      },
      {
        title: 'Maintenance',
        description: 'Review preventive service logs and repairs.',
        icon: Wrench,
        href: '/maintenance',
      },
      {
        title: 'Fuel Records',
        description: 'Track diesel usage, refills, and mileage.',
        icon: Fuel,
        href: '/fuel-records',
      },
    ],
  },
  {
    id: 'finance-admin',
    label: 'Finance & Admin',
    items: [
      {
        title: 'Invoices',
        description: 'Manage customer billing statements and dues.',
        icon: FileText,
        href: '/invoices',
      },
      {
        title: 'Payments',
        description: 'Review payment receipts and collection history.',
        icon: CreditCard,
        href: '/payments',
      },
      {
        title: 'Reports',
        description: 'View utilization, revenue, and operational summaries.',
        icon: BarChart3,
        href: '/reports',
      },
      {
        title: 'Settings',
        description: 'Manage business profile and preferences.',
        icon: Settings,
        href: '/settings',
      },
    ],
  },
];
