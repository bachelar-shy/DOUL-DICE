import { createHmac, randomBytes } from 'node:crypto';
import { createLeaveHandler } from '../leave/src/api.mjs';
import { LeaveError } from '../leave/src/domain.mjs';
import { openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';
import { testTenant } from '../leave/src/reset-approval.mjs';
export {parseWorkplaceTestConfig} from '../leave/src/test-config.mjs';
export {workplaceTestSeed} from '../leave/src/test-seed.mjs';

const localPeers = new Set(['127.0.0.1', '::ffff:127.0.0.1', '::1']);
const tenant = testTenant;

function singleHeader(req, name) {
  return (req.headersDistinct?.[name]?.length ?? 1) === 1 ? req.headers[name] : undefined;
}

export function workplaceIngress(req, { attendanceOrigin, testConfig, port }) {
  const forwardedHost = singleHeader(req, 'x-forwarded-host');
  if (!attendanceOrigin || !localPeers.has(req.socket.remoteAddress) ||
      singleHeader(req, 'x-forwarded-proto') !== 'https') return null;
  const origin = 'https://' + forwardedHost;
  if (origin === attendanceOrigin) return { origin, test: false };
  if (testConfig && port === 18826 && singleHeader(req, 'host') === '127.0.0.1:18826' &&
      singleHeader(req, 'x-dice-workplace-proxy') === 'dice-8444' && testConfig.hosts.has(forwardedHost))
    return { origin, test: true };
  return null;
}

export function workplaceOriginAllowed(req, ingress, required = false) {
  if (!ingress) return false;
  return req.headers.origin === undefined ? !required : singleHeader(req, 'origin') === ingress.origin;
}

export function isLeavePath(path) {
  return ['/workplace/leave','/api/workplace/leave'].some(prefix => path === prefix || path.startsWith(prefix + '/'));
}

export function createTestLeave({ config, identity, enforcePilotSession, authorize, now = () => new Date() }) {
  const store = openLeaveCheckpoint(config.checkpointPath,config);
  const secret = randomBytes(32);
  const authenticate = async (req,origin) => {
    try {
      const session = identity.sessionInfo(req);
      const expiresAt = await enforcePilotSession(req);
      await authorize(session.id);
      if (identity.user(req) !== session.id) throw new LeaveError('sign_in_required',401);
      return {
        actor:session.id, tenant, expiresAt,
        csrf:createHmac('sha256',secret).update(origin).update('\n').update(req.headers.authorization).digest('hex'),
      };
    } catch (error) {
      if (error.status === 401 || error.code === 'P2201' || error.status === 403)
        throw new LeaveError(error.status === 401 ? 'sign_in_required' : 'forbidden',error.status === 401 ? 401 : 403);
      throw error;
    }
  };
  const limitedStore = {
    read:store.read,
    write:(id, operation) => store.write(id,state => {
      const result = operation(state);
      if (state.receipts.length > 2000) throw new LeaveError('service_unavailable',503);
      return result;
    }),
  };
  const handle = async (req, res, url, ingress) => {
    const headers = new Headers();
    for (const name of ['origin','content-type','content-length','x-dice-csrf','idempotency-key']) {
      const value = singleHeader(req,name);
      if (value !== undefined) headers.set(name,value);
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const request = new Request(ingress.origin + url.pathname + url.search,{
      method:req.method,headers,...(hasBody?{body:req.iterator({destroyOnReturn:false}),duplex:'half'}:{}),
    });
    const handler = createLeaveHandler({ enabled:true, origin:ingress.origin, store:limitedStore, now,
      authenticate:() => authenticate(req,ingress.origin), publicAssets:true });
    const response = await handler(request);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
  const admitted = id => {
    if (typeof id !== 'string' || !id) return false;
    try { return limitedStore.read(tenant, state => state.employees?.[id]?.active === true); }
    catch { return false; }
  };
  return {handle, admitted, close:store.close};
}
