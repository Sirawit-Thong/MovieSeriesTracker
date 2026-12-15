
import {NextResponse} from 'next/server';
import {requireAdmin} from '@/lib/admin';
import {parsePageParam} from '@/lib/admin-params';
import prisma from '@/lib/db';
import {createLogger} from '@/lib/logger';
import {logAdminAction} from '@/lib/admin-audit';

const log = createLogger('admin:users');

const PAGE_SIZE = 20;


export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const {searchParams} = new URL(request.url);
    const page = parsePageParam(searchParams.get('page'));
    if (page === null) {
      return NextResponse.json({error: 'Invalid page parameter'}, {status: 400});
    }
    const search = searchParams.get('search');
    const role = searchParams.get('role');
    const banned = searchParams.get('banned');
    const skip = (page - 1) * PAGE_SIZE;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        {name: {contains: search, mode: 'insensitive'}},
        {email: {contains: search, mode: 'insensitive'}},
      ];
    }
    if (role && ['USER', 'ADMIN'].includes(role)) {
      where.role = role;
    }
    if (banned !== null && banned !== '') {
      where.banned = banned === 'true';
    }

    const [rawUsers, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          banned: true,
          createdAt: true,
          _count: {
            select: {userAnnotations: true, watchlists: true},
          },
          loginLogs: {
            select: {createdAt: true},
            orderBy: {createdAt: 'desc'},
            take: 1,
          },
        },
        orderBy: {createdAt: 'desc'},
        skip,
        take: PAGE_SIZE,
      }),
      prisma.user.count({where}),
    ]);

    const users = rawUsers.map(({loginLogs, ...user}) => ({
      ...user,
      lastLoginAt: loginLogs[0]?.createdAt ?? null,
    }));

    return NextResponse.json({
      users,
      total,
      page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
    });
  } catch (error) {
    log.error('Failed to fetch users', error);
    return NextResponse.json(
      {error: 'Internal server error'},
      {status: 500},
    );
  }
}


export async function PUT(request: Request) {
  try {
    const authResult = await requireAdmin();
    if (authResult.response) return authResult.response;
    const sessionUser = authResult.user;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({error: 'Invalid JSON body'}, {status: 400});
    }

    const {userId, role} = body;

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json(
        {error: 'userId is required and must be a string'},
        {status: 400},
      );
    }

    const validRoles = ['USER', 'ADMIN'];
    if (!role || typeof role !== 'string' || !validRoles.includes(role)) {
      return NextResponse.json(
        {error: `role must be one of: ${validRoles.join(', ')}`},
        {status: 400},
      );
    }

    if (userId === sessionUser.id) {
      return NextResponse.json(
        {error: 'Cannot change your own role'},
        {status: 400},
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: {id: userId},
      select: {role: true},
    });

    const updatedUser = await prisma.user.update({
      where: {id: userId},
      data: {role},
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        banned: true,
        createdAt: true,
      },
    });

    await logAdminAction({
      actorId: sessionUser.id,
      action: 'user.role_update',
      targetType: 'user',
      targetId: userId,
      metadata: {from: existingUser?.role ?? null, to: role},
    });

    return NextResponse.json(updatedUser);
  } catch (error) {
    log.error('Failed to update user', error);
    return NextResponse.json(
      {error: 'Internal server error'},
      {status: 500},
    );
  }
}


export async function DELETE(request: Request) {
  try {
    const authResult = await requireAdmin();
    if (authResult.response) return authResult.response;
    const sessionUser = authResult.user;

    const {searchParams} = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json(
        {error: 'userId is required'},
        {status: 400},
      );
    }

    if (userId === sessionUser.id) {
      return NextResponse.json(
        {error: 'Cannot delete your own account'},
        {status: 400},
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: {id: userId},
      select: {email: true},
    });

    await prisma.user.delete({where: {id: userId}});

    await logAdminAction({
      actorId: sessionUser.id,
      action: 'user.delete',
      targetType: 'user',
      targetId: userId,
      metadata: {email: existingUser?.email ?? null},
    });

    return NextResponse.json({success: true});
  } catch (error) {
    log.error('Failed to delete user', error);
    return NextResponse.json(
      {error: 'Internal server error'},
      {status: 500},
    );
  }
}


export async function PATCH(request: Request) {
  try {
    const authResult = await requireAdmin();
    if (authResult.response) return authResult.response;
    const sessionUser = authResult.user;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({error: 'Invalid JSON body'}, {status: 400});
    }

    const {userId, banned} = body;

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json(
        {error: 'userId is required and must be a string'},
        {status: 400},
      );
    }

    if (typeof banned !== 'boolean') {
      return NextResponse.json(
        {error: 'banned must be a boolean'},
        {status: 400},
      );
    }

    if (userId === sessionUser.id) {
      return NextResponse.json(
        {error: 'Cannot ban your own account'},
        {status: 400},
      );
    }

    const updatedUser = await prisma.user.update({
      where: {id: userId},
      data: {banned},
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        banned: true,
        createdAt: true,
      },
    });

    await logAdminAction({
      actorId: sessionUser.id,
      action: updatedUser.banned ? 'user.ban' : 'user.unban',
      targetType: 'user',
      targetId: userId,
      metadata: {banned: updatedUser.banned},
    });

    return NextResponse.json(updatedUser);
  } catch (error) {
    log.error('Failed to update user ban status', error);
    return NextResponse.json(
      {error: 'Internal server error'},
      {status: 500},
    );
  }
}
