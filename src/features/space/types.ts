import type { AccessSpace, SpaceAccess } from '../../api/spaces';

/** Kết quả space_access đã chắc chắn có `space` (SpaceGate lọc trường hợp null trước khi truyền xuống). */
export type GateAccess = SpaceAccess & { space: AccessSpace };
