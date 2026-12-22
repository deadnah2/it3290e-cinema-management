const zone = 'Asia/Ho_Chi_Minh';
const vnd = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const localClock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const localDate = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' });
const localShortDate = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short' });
const isoDate = new Intl.DateTimeFormat('en-CA', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric' });

export const money = (amount: number) => vnd.format(amount);
export const clock = (value: string) => localClock.format(new Date(value));
export const screeningTime = (value: string) => clock(value) + ' · ' + localDate.format(new Date(value));
export const screeningDate = (value: string) => isoDate.format(new Date(value));
export const today = () => isoDate.format(new Date());
const calendarDay = (value: string) => new Date(value.slice(0, 10) + 'T12:00:00+07:00');
export const dateOnly = (value: string) => localDate.format(calendarDay(value));
export const shortDate = (value: string) => localShortDate.format(calendarDay(value));
export const language = (value: string) => value === 'dubbed' ? 'Dubbed' : 'Subtitled';
export const paymentNames = { card: 'Card', cash: 'Cash', e_wallet: 'Digital wallet' };

const catalogLabels: Record<string, string> = {
  'Hành động': 'Action',
  'Phiêu lưu': 'Adventure',
  'Hoạt hình': 'Animation',
  'Hài': 'Comedy',
  'Kinh dị': 'Horror',
  'Tình cảm': 'Romance',
  'Tâm lý': 'Drama',
  'Khoa học viễn tưởng': 'Science fiction',
  'Tiếng Anh': 'English',
  'Tiếng Việt': 'Vietnamese',
  'Người lớn': 'Adult',
  HSSV: 'Student',
  'Trẻ em': 'Child',
  'Xuất trình thẻ học sinh, sinh viên khi soát vé': 'Show your student ID at the door.',
  'Dưới 13 tuổi': 'Under 13',
  'Bắp rang bơ': 'Butter popcorn',
  'Bắp phô mai': 'Cheese popcorn',
  'Nước suối': 'Bottled water',
  'Combo 1 bắp 1 nước': 'Popcorn and one drink',
  'Combo 1 bắp 2 nước': 'Popcorn and two drinks',
};

export const catalogLabel = (value: string) => catalogLabels[value] ?? value;
export const venueName = (value: string) => value.replace(/^CinemaX\b/, 'Afterglow');
