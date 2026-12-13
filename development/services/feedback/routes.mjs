// Framework-agnostic HTTP route dispatcher for DICE Feedback Center.
// Designed to plug into development/services/phase2/routes.mjs via Track G coordinator wiring.

import { API_PREFIX, fail } from './constants.mjs';

export function createFeedbackRoute(service) {
  if (!service || typeof service.ready !== 'function') {
    throw new TypeError('Explicit Feedback service required');
  }

  return async function feedbackRoute(ctx) {
    const pathname = ctx.url.pathname;
    const method = ctx.method;
    if (!pathname.startsWith(API_PREFIX)) {
      throw fail(404, 'NOT_FOUND', 'Not found');
    }
    if (typeof ctx.actor !== 'string' || !ctx.actor) {
      throw fail(401, 'LOGIN_REQUIRED', 'Login required');
    }
    const sub = pathname.slice(API_PREFIX.length);
    const q = Object.fromEntries(ctx.url.searchParams.entries());
    const readJson = async () => (typeof ctx.body === 'function' ? await ctx.body() : ctx.body);

    if (sub === '/capabilities' && method === 'GET') {
      return service.getCapabilities(ctx.actor);
    }
    if (sub === '/attachments' && method === 'POST') {
      const payload = ctx.rawBody
        ? {
            filename: ctx.headers?.['x-feedback-filename'] ?? 'image',
            content_type: ctx.headers?.['content-type']?.split(';')[0]?.trim() ?? null,
            rawBytes: ctx.rawBody,
          }
        : await readJson();
      const res = await service.stageAttachment(ctx.actor, ctx.idempotencyKey, payload);
      return { feedback_response:true,status:res.status,body:res.body };
    }
    let m;
    if ((m = sub.match(/^\/attachments\/([^/]+)\/content$/)) && method === 'GET') {
      const out = await service.readAttachmentContent(ctx.actor, decodeURIComponent(m[1]), {
        download: q.download === '1',
      });
      return { raw: true, ...out };
    }
    if ((m = sub.match(/^\/attachments\/([^/]+)\/delete$/)) && method === 'POST') {
      const res = await service.deleteStagedAttachment(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]));
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/reports' && method === 'POST') {
      const res = await service.submitReport(ctx.actor, ctx.idempotencyKey, await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/my/reports' && method === 'GET') {
      return service.listOwnReports(ctx.actor, q);
    }
    if ((m = sub.match(/^\/reports\/([^/]+)$/)) && method === 'GET') {
      return service.getReportDetail(ctx.actor, decodeURIComponent(m[1]));
    }
    if ((m = sub.match(/^\/reports\/([^/]+)\/clarifications$/)) && method === 'POST') {
      const res = await service.addClarification(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/reports\/([^/]+)\/notices\/ack$/)) && method === 'POST') {
      const res = await service.ackCompletionNotice(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]));
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/reports\/([^/]+)\/reopen$/)) && method === 'POST') {
      const res = await service.requestReopen(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/admin/assignees' && method === 'GET') return service.listAssignees(ctx.actor);
    if (sub === '/admin/reports' && method === 'GET') {
      return service.listAdminReports(ctx.actor, q);
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)$/)) && method === 'PATCH') {
      const res = await service.patchAdminReport(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)\/transition$/)) && method === 'POST') {
      const res = await service.transitionStatus(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)\/verification$/)) && method === 'POST') {
      const res = await service.recordVerification(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)\/deployment$/)) && method === 'POST') {
      const res = await service.recordDeployment(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)\/comments$/)) && method === 'POST') {
      const res = await service.addAdminComment(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/reports\/([^/]+)\/duplicate$/)) && method === 'POST') {
      const res = await service.linkDuplicate(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/admin/packages' && method === 'POST') {
      const res = await service.createDevPackage(ctx.actor, ctx.idempotencyKey, await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/admin/packages' && method === 'GET') {
      return service.listDevPackages(ctx.actor);
    }
    if ((m = sub.match(/^\/admin\/packages\/([^/]+)$/)) && method === 'GET') {
      return service.getDevPackage(ctx.actor, decodeURIComponent(m[1]));
    }
    if ((m = sub.match(/^\/admin\/packages\/([^/]+)\/links$/)) && method === 'PATCH') {
      const res = await service.updateDevPackageLinks(ctx.actor, ctx.idempotencyKey, decodeURIComponent(m[1]), await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if ((m = sub.match(/^\/admin\/packages\/([^/]+)\/export$/)) && method === 'GET') {
      const out = await service.exportDevPackage(ctx.actor, decodeURIComponent(m[1]), q.format || 'json');
      return { raw: true, ...out };
    }
    if (sub === '/admin/attachments/cleanup-orphans' && method === 'POST') {
      const res = await service.cleanupOrphanAttachments(ctx.actor, ctx.idempotencyKey, await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }
    if (sub === '/admin/roles' && method === 'GET') {
      return service.listFeedbackRoles(ctx.actor);
    }
    if (sub === '/admin/roles' && method === 'POST') {
      const res = await service.manageFeedbackRole(ctx.actor, ctx.idempotencyKey, await readJson());
      return { feedback_response:true,status:res.status,body:res.body };
    }

    throw fail(404, 'NOT_FOUND', 'Feedback route not found');
  };
}
