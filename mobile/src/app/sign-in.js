import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSession } from '../ctx/SessionContext';
import { apiClient, errorMessage } from '../api/client';
import { getTenant } from '../api/tokenStorage';

// Nhap tay Ma cong ty (ORN/ACE/BEL) giong man dang nhap Web - moi Cong ty 1 database rieng.
export default function SignIn() {
  const { signIn } = useSession();
  const [tenantCode, setTenantCode] = useState('');
  const [tenants, setTenants] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    getTenant().then((saved) => saved && setTenantCode(saved));
    apiClient
      .get('/api/tenants')
      .then((res) => setTenants(res.data.data || []))
      .catch(() => setTenants([]));
  }, []);

  async function handleSubmit() {
    const code = tenantCode.trim().toUpperCase();
    if (!code || !username || !password) {
      setError('Nhap day du ma cong ty, tai khoan va mat khau');
      return;
    }
    if (tenants.length && !tenants.some((t) => t.code === code)) {
      setError('Ma cong ty khong ton tai');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signIn(code, username, password);
      router.replace('/');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.title}>App Van Sale</Text>
      <Text style={styles.subtitle}>Dang nhap de tiep tuc</Text>

      <TextInput
        style={styles.input}
        placeholder="Ma cong ty (vd ORN, ACE, BEL)"
        autoCapitalize="characters"
        autoCorrect={false}
        value={tenantCode}
        onChangeText={(v) => setTenantCode(v.toUpperCase())}
      />
      <TextInput
        style={styles.input}
        placeholder="Tai khoan"
        autoCapitalize="none"
        value={username}
        onChangeText={setUsername}
      />
      <TextInput
        style={styles.input}
        placeholder="Mat khau"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.button} onPress={handleSubmit} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Dang nhap</Text>}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 32 },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#1677ff',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#d4380d', marginBottom: 12, textAlign: 'center' },
});
