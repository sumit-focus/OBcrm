import React from 'react';

interface Props {
  children: React.ReactNode;
}

const TenantAdminLayout: React.FC<Props> = ({ children }) => (
  <div>{children}</div>
);

export default TenantAdminLayout;
