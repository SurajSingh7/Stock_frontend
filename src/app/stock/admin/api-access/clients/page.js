import ApiClientsList from '@/modules/apiAccess/ApiClientsList';
import RequireAdmin from '@/modules/accessControl/RequireAdmin';

const Page = () => (
  <RequireAdmin>
    <ApiClientsList />
  </RequireAdmin>
);

export default Page;
