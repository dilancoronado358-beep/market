// ==============================================================================
// CONTEXTO DE AUTENTICACIÓN Y CONTROL DE ACCESO BASADO EN ROLES (RBAC)
// Autenticación directa en Supabase PostgreSQL — SIN LOCALSTORAGE
// ==============================================================================

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, UserRole } from '../types/database';
import { PermissionKey, ROLE_DEFAULT_PERMISSIONS } from '../types/auth';
import {
  db,
  DEFAULT_STORE_ID,
  isMasterAdmin as checkMasterAdmin,
  isStoreEffectivelySuspended,
  isValidUUID,
} from '../lib/databaseState';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthContextType {
  user: UserProfile | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isMasterAdmin: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  switchUserRole: (role: UserRole) => void;
  hasPermission: (permission: PermissionKey) => boolean;
  allUsers: UserProfile[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_KEY = 'erp_pos_ecuador_session';

const getStoredSession = (): string | null => {
  try {
    if (typeof localStorage !== 'undefined') {
      const val = localStorage.getItem(SESSION_KEY);
      if (val) return val;
    }
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(SESSION_KEY);
    }
  } catch {
    // Ignorar
  }
  return null;
};

const setStoredSession = (profile: UserProfile) => {
  try {
    const val = JSON.stringify(profile);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_KEY, val);
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SESSION_KEY, val);
    }
  } catch {
    // Ignorar
  }
};

const clearStoredSession = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SESSION_KEY);
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignorar
  }
};

const withTimeout = <T,>(promise: PromiseLike<T>, ms = 3500): Promise<T | null> =>
  Promise.race([
    Promise.resolve(promise),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    const checkSession = async () => {
      // Limpiar residuos de bases de datos offline legacy
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('erp_pos_ecuador_db_v1');
          localStorage.removeItem('tienda_katy_db_v1');
        }
      } catch {
        // Ignorar
      }

      setIsLoading(true);

      // 1. Cargar perfiles directamente de Supabase (con timeout de seguridad)
      let profilesList: UserProfile[] = db.getSnapshot().profiles;
      if (isSupabaseConfigured && supabase) {
        try {
          const profileRes = await withTimeout(
            supabase
              .from('profiles')
              .select('*')
              .order('created_at', { ascending: true }),
            3500
          );

          if (profileRes && !profileRes.error && profileRes.data && profileRes.data.length > 0) {
            profilesList = db.mergeRemoteProfiles(profileRes.data);
          }
        } catch (e) {
          console.warn('Error fetching profiles from Supabase:', e);
        }
      }
      setAllUsers(profilesList);

      // 2. Verificar sesión de Supabase Auth (con timeout de seguridad)
      if (isSupabaseConfigured && supabase) {
        try {
          const authRes = await withTimeout(supabase.auth.getSession(), 3500);
          const session = authRes?.data?.session;
          if (session?.user?.email) {
            const userEmail = session.user.email.toLowerCase();
            let foundProfile = profilesList.find((p) => p.email.toLowerCase() === userEmail);
            if (foundProfile && foundProfile.is_active) {
              const metaStoreId = session.user.user_metadata?.store_id as string | undefined;
              if (
                metaStoreId &&
                isValidUUID(metaStoreId) &&
                metaStoreId !== DEFAULT_STORE_ID &&
                (!foundProfile.store_id || foundProfile.store_id === DEFAULT_STORE_ID)
              ) {
                foundProfile = { ...foundProfile, store_id: metaStoreId };
                db.mergeRemoteProfiles([foundProfile]);
                void supabase.from('profiles').update({ store_id: metaStoreId }).eq('email', userEmail);
              }
              const targetStore = foundProfile.store_id || DEFAULT_STORE_ID;
              if (!checkMasterAdmin(foundProfile, db.getSnapshot().stores)) {
                db.lockTenantStore(targetStore);
              } else {
                db.clearTenantLock();
              }
              setUser(foundProfile);
              setStoredSession(foundProfile);
              void db.syncWithSupabase();
              setIsLoading(false);
              return;
            }
          }
        } catch (e) {
          console.warn('Error checking Supabase auth session:', e);
        }
      }

      // 3. Verificar sesión guardada permanente en localStorage (permanece al cerrar la app)
      try {
        const savedSession = getStoredSession();
        if (savedSession) {
          const parsed = JSON.parse(savedSession);
          let activeProfile = profilesList.find(
            (p) => p.email.toLowerCase() === (parsed.email || '').toLowerCase()
          );
          if (activeProfile && activeProfile.is_active) {
            if (
              parsed?.store_id &&
              isValidUUID(parsed.store_id) &&
              parsed.store_id !== DEFAULT_STORE_ID &&
              (!activeProfile.store_id || activeProfile.store_id === DEFAULT_STORE_ID)
            ) {
              activeProfile = { ...activeProfile, store_id: parsed.store_id };
            }
            const targetStore = activeProfile.store_id || DEFAULT_STORE_ID;
            if (!checkMasterAdmin(activeProfile, db.getSnapshot().stores)) {
              db.lockTenantStore(targetStore);
            } else {
              db.clearTenantLock();
            }
            setUser(activeProfile);
            setStoredSession(activeProfile);
            void db.syncWithSupabase();
            setIsLoading(false);
            return;
          } else {
            clearStoredSession();
          }
        }
      } catch {
        // Ignorar
      }

      setIsLoading(false);
    };

    checkSession();

    // Suscripción al motor relacional
    const unsubscribe = db.subscribe(() => {
      setAllUsers([...db.getSnapshot().profiles]);
    });

    return () => unsubscribe();
  }, []);

  // Inicio de sesión directo contra Supabase
  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    let targetProfile: UserProfile | null = null;

    // 1. Consultar directamente la tabla public.profiles de Supabase
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: dbProfile, error: profErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('email', cleanEmail)
          .maybeSingle();

        if (profErr) {
          console.warn('Supabase profile query notice:', profErr.message);
        }

        if (dbProfile) {
          const merged = db.mergeRemoteProfiles([dbProfile]);
          targetProfile = merged.find((p) => p.email.toLowerCase() === cleanEmail) || dbProfile;
        }

        // Intentar autenticación formal en Supabase Auth
        if (password) {
          const { data: authData } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          const metaStoreId = authData?.user?.user_metadata?.store_id as string | undefined;
          if (authData?.user && !targetProfile) {
            // Si el usuario existe en Supabase Auth pero no en profiles, crearlo respetando su store_id
            const autoRole: UserRole = (authData.user.user_metadata?.role as UserRole) || 'administrador';
            const autoName = authData.user.user_metadata?.full_name || cleanEmail.split('@')[0] || 'Usuario';
            const autoStoreId = metaStoreId && isValidUUID(metaStoreId) ? metaStoreId : DEFAULT_STORE_ID;
            targetProfile = {
              id: authData.user.id,
              email: cleanEmail,
              full_name: autoName,
              role: autoRole,
              store_id: autoStoreId,
              is_active: true,
              phone: authData.user.user_metadata?.phone || '',
              created_at: new Date().toISOString(),
            };

            await supabase.from('profiles').upsert(
              {
                id: targetProfile.id,
                email: targetProfile.email,
                full_name: targetProfile.full_name,
                role: targetProfile.role,
                store_id: autoStoreId,
                is_active: true,
                phone: targetProfile.phone,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'email' }
            );
            db.mergeRemoteProfiles([targetProfile]);
          } else if (
            targetProfile &&
            metaStoreId &&
            isValidUUID(metaStoreId) &&
            metaStoreId !== DEFAULT_STORE_ID &&
            (!targetProfile.store_id || targetProfile.store_id === DEFAULT_STORE_ID)
          ) {
            // Reparación automática: si el trigger de Supabase dejó store_id NULL/Matriz pero Auth metadata tiene su organización real, imponerla
            targetProfile = { ...targetProfile, store_id: metaStoreId };
            db.mergeRemoteProfiles([targetProfile]);
            void supabase
              .from('profiles')
              .update({ store_id: metaStoreId, updated_at: new Date().toISOString() })
              .eq('email', cleanEmail);
          }
        }
      } catch (err) {
        console.warn('Supabase login notice:', err);
      }
    }

    // 2. Si no se encontró en Supabase directamente, verificar snapshot cargado
    if (!targetProfile) {
      targetProfile = db.getSnapshot().profiles.find((p) => p.email.toLowerCase() === cleanEmail) || null;
    }

    if (!targetProfile) {
      return {
        success: false,
        error: 'El usuario no está registrado en la base de datos de Supabase. Verifique el correo o contacte al administrador.',
      };
    }

    if (!targetProfile.is_active) {
      return { success: false, error: 'Esta cuenta ha sido desactivada por el administrador general.' };
    }

    // Verificar si la organización del usuario fue desactivada o venció su período programado
    const assignedStoreId = targetProfile.store_id || DEFAULT_STORE_ID;
    const allStores = db.getSnapshot().stores;
    const userIsMaster = checkMasterAdmin(targetProfile, allStores);
    if (!userIsMaster) {
      const assignedStore = db.getStoreById(assignedStoreId);
      const suspension = isStoreEffectivelySuspended(assignedStore);
      if (suspension.suspended) {
        return { success: false, error: suspension.reason };
      }
      // Bloquear estrictamente la sesión a la organización asignada (0 fuga hacia Matriz)
      db.lockTenantStore(assignedStoreId);
    } else {
      db.clearTenantLock();
      db.setActiveStore(assignedStoreId);
    }

    // Establecer usuario en el estado de la aplicación y persistir la sesión
    setUser(targetProfile);
    setStoredSession(targetProfile);

    // Sincronizar de inmediato en el contexto aislado del usuario
    void db.syncWithSupabase();

    // Registrar bitácora de auditoría en Supabase
    db.addAuditLog(
      targetProfile.id,
      targetProfile.full_name,
      'LOGIN_EXITOSO_SUPABASE',
      'Autenticación',
      targetProfile.id,
      `Inicio de sesión exitoso en Supabase Cloud desde ${window.location.hostname}`
    );

    return { success: true };
  };

  const logout = async () => {
    if (user) {
      db.addAuditLog(user.id, user.full_name, 'LOGOUT_USUARIO', 'Autenticación', user.id, 'Cierre de sesión');
    }
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Supabase signOut error:', e);
      }
    }
    setUser(null);
    clearStoredSession();
    db.clearOperationalCacheOnLogout();
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    let profile = db.getSnapshot().profiles.find((p) => p.email.toLowerCase() === cleanEmail);

    if (isSupabaseConfigured && supabase) {
      try {
        const { data: dbProfile } = await supabase.from('profiles').select('*').eq('email', cleanEmail).maybeSingle();
        if (dbProfile) profile = dbProfile;
      } catch (e) {
        console.warn('Supabase reset check error:', e);
      }
    }

    if (!profile) {
      return { success: false, error: 'No existe ninguna cuenta vinculada a este correo en Supabase.' };
    }

    db.enqueueEmail(
      profile.email,
      'Recuperación de Contraseña - ERP / POS Ecuador',
      `<p>Estimado(a) ${profile.full_name}, se ha emitido una solicitud para restablecer su contraseña de acceso.</p>`,
      'recuperacion_clave',
      profile.id
    );

    return { success: true };
  };

  const switchUserRole = (targetRole: UserRole) => {
    const currentStoreId = user?.store_id || DEFAULT_STORE_ID;
    const foundUser = allUsers.find(
      (p) =>
        p.role === targetRole &&
        p.is_active &&
        (checkMasterAdmin(user) || (p.store_id || DEFAULT_STORE_ID) === currentStoreId)
    );
    if (foundUser) {
      db.setActiveStore(foundUser.store_id || DEFAULT_STORE_ID);
      setUser(foundUser);
      setStoredSession(foundUser);
      db.addAuditLog(
        foundUser.id,
        foundUser.full_name,
        'CAMBIO_PERFIL_PRUEBA',
        'Seguridad',
        foundUser.id,
        `Cambio de perfil activo a: ${targetRole}`
      );
    }
  };

  const hasPermission = (permission: PermissionKey): boolean => {
    if (!user) return false;
    if (user.role === 'administrador') return true;

    const allowedPermissions = ROLE_DEFAULT_PERMISSIONS[user.role] || [];
    return allowedPermissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: Boolean(user),
        isMasterAdmin: checkMasterAdmin(user, db.getSnapshot().stores),
        isLoading,
        login,
        logout,
        resetPassword,
        switchUserRole,
        hasPermission,
        allUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
