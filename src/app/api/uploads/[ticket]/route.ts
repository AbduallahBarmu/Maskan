import { fileStorage } from '@/server/storage';
import { readTicket } from '@/server/storage/local';

/**
 * Development and tests only (STORAGE_DRIVER=local): stands in for the storage's own
 * presigned upload address. The ticket is signed by the server and says which file, what
 * type and how many bytes, for ten minutes.
 */
export async function PUT(request: Request, { params }: RouteContext<'/api/uploads/[ticket]'>) {
  if ((process.env.STORAGE_DRIVER ?? 'local') !== 'local')
    return new Response(null, { status: 404 });
  const ticket = readTicket((await params).ticket, new Date());
  if (!ticket) return new Response(null, { status: 403 });
  if (request.headers.get('content-type') !== ticket.type)
    return new Response(null, { status: 415 });
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length !== ticket.size) return new Response(null, { status: 400 });
  await fileStorage().write(ticket.key, body, ticket.type);
  return new Response(null, { status: 200 });
}
