import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, GroupRole, Prisma } from '@prisma/client';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto } from './dto/create-event.dto';
import { ListEventsQueryDto } from './dto/list-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  async listGroupEvents(groupId: string, query: ListEventsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const q = (query.q ?? '').trim();

    const eventDateFilter: Prisma.DateTimeFilter = {};
    if (query.from) {
      eventDateFilter.gte = new Date(query.from);
    }
    if (query.to) {
      const toDate = new Date(query.to);
      // Include full end day when a YYYY-MM-DD date string is supplied.
      if (query.to.length === 10) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      eventDateFilter.lte = toDate;
    }

    const where: Prisma.EventWhereInput = {
      groupId,
      ...(query.status ? { status: query.status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(Object.keys(eventDateFilter).length > 0
        ? { eventDate: eventDateFilter }
        : {}),
    };

    const [total, events] = await Promise.all([
      this.prisma.event.count({ where }),
      this.prisma.event.findMany({
        where,
        orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          createdBy: {
            select: { id: true, name: true, username: true, avatarPath: true },
          },
          expenses: {
            select: { totalAmount: true },
          },
          _count: {
            select: { expenses: true, settlements: true },
          },
        },
      }),
    ]);

    const data = events.map((ev) => ({
      id: ev.id,
      groupId: ev.groupId,
      title: ev.title,
      description: ev.description,
      eventDate: ev.eventDate,
      status: ev.status,
      createdById: ev.createdById,
      createdBy: ev.createdBy,
      createdAt: ev.createdAt,
      expenseCount: ev._count.expenses,
      settlementCount: ev._count.settlements,
      totalExpenseAmount: ev.expenses.reduce((sum, e) => sum + e.totalAmount, 0),
    }));

    return {
      data,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async createEvent(groupId: string, callerId: string, dto: CreateEventDto) {
    const event = await this.prisma.event.create({
      data: {
        groupId,
        title: dto.title,
        description: dto.description ?? null,
        eventDate: new Date(dto.eventDate),
        status: EventStatus.OPEN,
        createdById: callerId,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
      },
    });
    return { event };
  }

  async getEvent(eventId: string, callerId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
        group: {
          include: {
            members: {
              orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    username: true,
                    avatarPath: true,
                  },
                },
              },
            },
          },
        },
        _count: { select: { expenses: true, settlements: true } },
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const myMembership = event.group.members.find((m) => m.userId === callerId);
    const totalExpenseAgg = await this.prisma.expense.aggregate({
      where: { eventId },
      _sum: { totalAmount: true },
    });

    return {
      event: {
        id: event.id,
        groupId: event.groupId,
        groupName: event.group.name,
        title: event.title,
        description: event.description,
        eventDate: event.eventDate,
        status: event.status,
        createdById: event.createdById,
        createdBy: event.createdBy,
        createdAt: event.createdAt,
        myRole: myMembership?.role ?? GroupRole.MEMBER,
        members: event.group.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          role: m.role,
          user: m.user,
        })),
        expenseCount: event._count.expenses,
        settlementCount: event._count.settlements,
        totalExpenseAmount: totalExpenseAgg._sum.totalAmount ?? 0,
      },
    };
  }

  async updateEvent(eventId: string, callerId: string, dto: UpdateEventDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: event.groupId, userId: callerId } },
    });
    const isAdmin = membership?.role === GroupRole.ADMIN;
    if (event.createdById !== callerId && !isAdmin) {
      throw new ForbiddenException(
        'Hanya pembuat event atau admin grup yang bisa mengubah event ini.',
      );
    }

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description || null }
          : {}),
        ...(dto.eventDate !== undefined
          ? { eventDate: new Date(dto.eventDate) }
          : {}),
      },
    });
    return { event: updated };
  }

  async deleteEvent(eventId: string, callerId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: event.groupId, userId: callerId } },
    });
    const isAdmin = membership?.role === GroupRole.ADMIN;
    if (event.createdById !== callerId && !isAdmin) {
      throw new ForbiddenException(
        'Hanya pembuat event atau admin grup yang bisa menghapus event ini.',
      );
    }

    await this.prisma.event.delete({ where: { id: eventId } });
    return { message: 'Event berhasil dihapus.' };
  }
}
