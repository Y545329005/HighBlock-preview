// 预约记录（2026-12-05）
//
// 原型没有排期后端，预约只存本机。键与读写函数集中在这里：
// 顾问页负责写，待办中心负责读，两处用同一个键，避免「约了但待办看不到」。
export const APPOINTMENT_STORE_KEY = 'hbtc-advisor-appointments';

export function readAppointments() {
  try {
    const list = JSON.parse(localStorage.getItem(APPOINTMENT_STORE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

export function writeAppointments(list) {
  try {
    localStorage.setItem(APPOINTMENT_STORE_KEY, JSON.stringify(list));
  } catch (e) {
    /* 隐私模式静默 */
  }
}
