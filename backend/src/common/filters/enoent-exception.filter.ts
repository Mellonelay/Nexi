import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import type { Request, Response } from "express";

/**
 * Intercepts Node.js ENOENT (file-not-found) errors thrown by ServeStaticModule
 * when requests arrive for paths that don't exist on disk (e.g. bot scanner probes).
 * Returns a clean 404 JSON response and prevents these errors from being reported
 * to Sentry as unhandled exceptions.
 */
@Catch()
export class EnoentExceptionFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (
      exception instanceof Error &&
      (exception as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      const ctx = host.switchToHttp();
      const response = ctx.getResponse<Response>();
      response.status(404).json({ statusCode: 404, message: "Not Found" });
      return;
    }
    // Nest selects one exception filter rather than chaining catch blocks.
    // Preserve native JSON for Spot/Margin and Options opening rejections.
    // The existing Options client already handles the typed stale-config response;
    // this does not change approved Options terms, settlement or controls.
    if (host.getType() === 'http' && exception instanceof HttpException && /^\/(?:api\/)?(?:spot(?:\/|$)|binary\/position\/?$)/.test(host.switchToHttp().getRequest<Request>().path)) {
      super.catch(exception, host);
      return;
    }
    if (host.getType() === 'http' && exception instanceof HttpException &&
        /^\/(?:api\/)?loans\/apply\/?$/.test(host.switchToHttp().getRequest<Request>().path)) {
      const payload = exception.getResponse();
      if (typeof payload === "object" && payload !== null && "code" in payload && payload.code === "LOAN_TERMS_CHANGED") {
        super.catch(exception, host);
        return;
      }
    }
    // These Admin commands require truthful typed rejection/conflict receipts.
    if (host.getType() === "http" && exception instanceof HttpException &&
        /^\/(?:api\/)?admin\/(?:financial-corrections|durable-jobs|system-config|feature-flags|wallet-networks|mining-plans|loan-plans|market\/(?:assets\/visibility|networks\/visibility|feeds\/status)|spot\/(?:pairs\/maintenance|margin\/config|orders\/[^/]+\/cancel)|withdrawals\/[^/]+\/(?:approve|reject)|incidents\/[^/]+\/acknowledge|binary\/pairs\/maintenance|users\/[^/]+\/sessions\/revoke|maintenance-windows|currencies|address)(?:\/|$)/.test(host.switchToHttp().getRequest<Request>().path)) {
      super.catch(exception, host);
      return;
    }
    if (host.getType() === "http" && exception instanceof HttpException &&
        /^\/(?:api\/)?communications\/admin\/(?:notifications|messages\/moderation\/[^/]+|announcements(?:\/[^/]+(?:\/publish)?)?|learn(?:\/[^/]+(?:\/publish)?|\/categories(?:\/[^/]+)?)?)\/?$/.test(host.switchToHttp().getRequest<Request>().path)) {
      super.catch(exception, host);
      return;
    }
    if (host.getType() === "http" && exception instanceof HttpException &&
        /^\/(?:api\/)?mining\/(?:admin\/plan|subscribe|subscription-status)\/?$/.test(host.switchToHttp().getRequest<Request>().path)) {
      super.catch(exception, host);
      return;
    }
    if (host.getType() === "http" && exception instanceof HttpException && /^\/(?:api\/)?financial\/(?:conversion\/(?:quote|accept|acceptance-status)|admin\/withdrawals\/(?:approve|reject))(?:\/|$)/.test(host.switchToHttp().getRequest<Request>().path)) {
      super.catch(exception, host);
      return;
    }
    // Other existing surfaces remain outside the present source repair.
    throw exception;
  }
}
