import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { catalogLabel as englishLabel, money as englishMoney, paymentNames } from '../format';
import { errorText, type PaymentMethod } from '../api';

const Locale = createContext({ vi: false, toggle: () => {} });
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const labels: Record<string, string> = {
  Standard: 'Thường',
  Couple: 'Ghế đôi',
  English: 'Tiếng Anh',
  Japanese: 'Tiếng Nhật',
  Korean: 'Tiếng Hàn',
  'No dialogue': 'Không lời',
  'Snacks and drinks': 'Bắp nước',
};
const messages: Record<string, string> = {
  'No member matches this number. Check it or leave it blank.':
    'Số điện thoại chưa đăng ký thành viên. Kiểm tra lại hoặc để trống để bán cho khách vãng lai.',
  'These tickets have already been printed. Visit the counter for a replacement.':
    'Đơn này đã được in hết vé. Nếu cần in lại, vui lòng gặp nhân viên tại quầy.',
  'Tickets can only be printed for a paid booking.': 'Chỉ có thể in vé của đơn đã thanh toán và chưa bị hủy.',
  'This ticket has been checked in and cannot be reprinted.': 'Vé đã được soát, không thể in lại.',
  'This employee account is inactive.': 'Tài khoản nhân viên đã ngừng hoạt động.',
  'The cinema server couldn’t process this request. Try again.': 'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.',
  'This promo code is invalid or unavailable.': 'Mã giảm giá không hợp lệ hoặc đã hết hạn.',
  'The booking total is below the minimum for this promo code.': 'Đơn chưa đạt giá trị tối thiểu để dùng mã.',
  'This promo code has reached its usage limit.': 'Mã giảm giá đã hết lượt sử dụng.',
  'Enter a whole number of points, 0 or higher.': 'Vui lòng nhập số điểm nguyên không âm.',
  'You don’t have enough points.': 'Bạn không đủ điểm.',
  'The points you entered exceed the remaining balance.': 'Số điểm vượt quá số tiền cần thanh toán.',
  'This screening has been cancelled.': 'Suất chiếu đã bị hủy.',
  'Your seat hold expired.': 'Đã hết hạn giữ ghế.',
  'This booking has already been paid.': 'Đơn này đã được thanh toán.',
  'Points can only be redeemed online.': 'Chỉ dùng được điểm khi đặt vé trực tuyến.',
  'This screening is no longer open for booking.': 'Suất chiếu đã ngừng bán vé.',
  'A selected seat is out of service.': 'Một ghế bạn chọn đang ngừng phục vụ.',
  'Someone else booked a selected seat. Review the updated seat map.':
    'Có ghế vừa được đặt. Vui lòng kiểm tra lại sơ đồ.',
  'Your sign-in details are incorrect.': 'Email, số điện thoại hoặc mật khẩu không đúng.',
  'This email is already registered.': 'Email này đã được đăng ký.',
  'This phone number is already registered.': 'Số điện thoại này đã được đăng ký.',
  'Check your entries and try again.': 'Vui lòng kiểm tra thông tin và thử lại.',
  'Please sign in to continue.': 'Vui lòng đăng nhập để tiếp tục.',
  'Your account cannot perform this action at this cinema.': 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
  'This item could not be found.': 'Không tìm thấy thông tin.',
  'Can’t reach the cinema server. Try again.': 'Không kết nối được tới rạp. Vui lòng thử lại.',
  'This action conflicts with the current booking. Check the details and try again.':
    'Thông tin đặt vé đã thay đổi. Vui lòng kiểm tra lại.',
};

export function CustomerLanguage({ children }: { children: ReactNode }) {
  const [vi, setVi] = useState(() => localStorage.getItem('afterglow.language') !== 'en');
  useEffect(() => {
    document.documentElement.lang = vi ? 'vi' : 'en';
    document.title = vi ? 'Afterglow Cinema • Phim và vé' : 'Afterglow Cinema • Movies and tickets';
    localStorage.setItem('afterglow.language', vi ? 'vi' : 'en');
    return () => {
      document.documentElement.lang = 'en';
      document.title = 'Afterglow Cinema';
    };
  }, [vi]);
  return <Locale.Provider value={{ vi, toggle: () => setVi((old) => !old) }}>{children}</Locale.Provider>;
}

// Staff and public kiosks always use Vietnamese, independently of the customer's saved language.
export function CounterLanguage({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = 'vi';
    document.title = 'Afterglow Cinema • Dịch vụ tại rạp';
    return () => {
      document.documentElement.lang = 'en';
      document.title = 'Afterglow Cinema';
    };
  }, []);
  return <Locale.Provider value={{ vi: true, toggle: () => {} }}>{children}</Locale.Provider>;
}

export function useLanguage() {
  const { vi, toggle } = useContext(Locale);
  const t = (en: string, vietnamese: string) => (vi ? vietnamese : en);
  return {
    vi,
    t,
    toggle,
    label: (value: string) => (vi ? (labels[value] ?? value) : englishLabel(value)),
    money: (value: number) => (vi ? vnd.format(value) : englishMoney(value)),
    payment: (value: PaymentMethod) =>
      vi ? { cash: 'Tiền mặt', card: 'Thẻ', e_wallet: 'Ví điện tử' }[value] : paymentNames[value],
    describe: (value: string) => (vi ? (messages[value] ?? 'Đã xảy ra lỗi. Vui lòng thử lại.') : value),
    problem: (e: unknown) => (vi ? (messages[errorText(e)] ?? 'Đã xảy ra lỗi. Vui lòng thử lại.') : errorText(e)),
  };
}
