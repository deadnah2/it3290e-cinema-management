import { EmployeeRole } from '@prisma/client';

// sub là customer_id khi role = customer, là employee_id khi là nhân viên
export interface IJwtPayload {
  sub: number;
  role: EmployeeRole | 'customer';
  cinemaId: number | null;
}
