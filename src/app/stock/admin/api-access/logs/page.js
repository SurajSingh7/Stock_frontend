import ApiLogs from '@/modules/apiAccess/ApiLogs';
import RequireAdmin from '@/modules/accessControl/RequireAdmin';

const Page = () => (
  <RequireAdmin>
    <ApiLogs />
  </RequireAdmin>
);

export default Page;
