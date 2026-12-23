// Lựa chọn hiển thị của khung quản trị (D-62), nhớ theo máy. localStorage bị chặn thì dùng mặc định.

const NAV_KEY = 'sv.ops.nav';
const GROUPS_KEY = 'sv.ops.closedGroups';

export type NavMode = 'open' | 'rail';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* không nhớ được thì lần sau về mặc định */
  }
}

export function readNavMode(): NavMode {
  return read(NAV_KEY) === 'rail' ? 'rail' : 'open';
}

export function writeNavMode(mode: NavMode) {
  write(NAV_KEY, mode);
}

export function readClosedGroups(): ReadonlySet<string> {
  return new Set((read(GROUPS_KEY) ?? '').split(',').filter(Boolean));
}

export function writeClosedGroups(groups: ReadonlySet<string>) {
  write(GROUPS_KEY, [...groups].join(','));
}
