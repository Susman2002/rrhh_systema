import { Spin } from 'antd';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { RoleCode } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

type ProtectedRouteProps = {
  children: ReactNode;
  roles?: RoleCode[];
};

export default function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return (
      <div className="center-box">
        <Spin size="large" />
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && roles.length > 0 && !roles.some((role) => user.roles.includes(role))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
