export type DashboardListItem = {
  day: string;
  weekDay: string;
  name: string;
  meta: string;
};

export type TaskItem = {
  id: string;
  title: string;
  window: string;
  ownerInitial: string;
  ownerTone: string;
};

export type HighlightItem = {
  id: string;
  title: string;
  timestamp: string;
};

export const dashboardBirthdays: DashboardListItem[] = [
  {
    day: '23',
    weekDay: 'Thu',
    name: 'Kanchan Poudyal',
    meta: 'Birthday: Apr 23',
  },
  {
    day: '07',
    weekDay: 'Tue',
    name: 'Nirmal Chalise',
    meta: 'Birthday: Jul 07',
  },
  {
    day: '18',
    weekDay: 'Sat',
    name: 'Aakriti Subedi',
    meta: 'Birthday: Jul 18',
  },
  {
    day: '22',
    weekDay: 'Wed',
    name: 'Bibek Yadav',
    meta: 'Birthday: Jul 22',
  },
];

export const dashboardAnniversaries: DashboardListItem[] = [
  {
    day: '27',
    weekDay: 'Mon',
    name: 'Priya Gurung',
    meta: 'Anniversary: Apr 27',
  },
  {
    day: '04',
    weekDay: 'Mon',
    name: 'Sushmita Bhattarai',
    meta: 'Anniversary: May 04',
  },
  {
    day: '11',
    weekDay: 'Mon',
    name: 'Sohil Parajuli',
    meta: 'Anniversary: May 11',
  },
  {
    day: '01',
    weekDay: 'Mon',
    name: 'Anjana Dhakal',
    meta: 'Anniversary: Jun 01',
  },
];

export const dashboardTasks: TaskItem[] = [
  {
    id: 'task-1',
    title: 'Document collect',
    window: 'Today, 10:00 AM',
    ownerInitial: 'T',
    ownerTone: 'bg-fuchsia-600',
  },
  {
    id: 'task-2',
    title: 'Call parents for interview slot',
    window: 'Today, 02:15 PM',
    ownerInitial: 'R',
    ownerTone: 'bg-sky-600',
  },
];

export const dashboardHighlights: HighlightItem[] = [
  {
    id: 'highlight-1',
    title: 'Sweden: Late application courses',
    timestamp: '1 month ago',
  },
  {
    id: 'highlight-2',
    title: 'Scholarship shortlist follow-up window',
    timestamp: '3 days ago',
  },
];
