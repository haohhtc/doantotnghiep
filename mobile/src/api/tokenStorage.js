import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// expo-secure-store CHI ho tro Android/iOS, khong co tren web (xem docs.expo.dev/versions/.../sdk/securestore)
// - goi thang tren web se loi. Dung localStorage thay the khi chay web, giong pattern o useStorageState.js.
const TOKEN_KEY = 'token';
// Ma Cong ty (ORN/ACE/BEL) - quyet dinh Backend dung database nao (header X-Tenant). Giu lai sau khi
// dang xuat de lan sau dien san o man dang nhap.
const TENANT_KEY = 'tenantCode';

async function getItem(key) {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function setItem(key, value) {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeItem(key) {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const getToken = () => getItem(TOKEN_KEY);
export const setToken = (value) => setItem(TOKEN_KEY, value);
export const clearToken = () => removeItem(TOKEN_KEY);

export const getTenant = () => getItem(TENANT_KEY);
export const setTenant = (code) => setItem(TENANT_KEY, code);
