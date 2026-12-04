import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useAuthStore from '../../store/authStore';
import Header from './Header';

export default function Layout({ children, requireAuth = true }) {
    const router = useRouter();
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
    // The first client render uses the prerendered (logged-out) state. Wait
    // until the saved session is restored before deciding to redirect, or a
    // page reload would bounce a signed-in user to /login.
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        const unsubscribe = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
        setHydrated(useAuthStore.persist.hasHydrated());
        return unsubscribe;
    }, []);

    useEffect(() => {
        if (hydrated && requireAuth && !isAuthenticated) {
            router.replace('/login');
        }
    }, [hydrated, isAuthenticated, requireAuth, router]);

    if (requireAuth && (!hydrated || !isAuthenticated)) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
                    <p className="mt-4 text-gray-600">Loading...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {requireAuth && <Header />}
            <main className={requireAuth ? 'py-8' : ''}>
                {children}
            </main>
        </div>
    );
}
