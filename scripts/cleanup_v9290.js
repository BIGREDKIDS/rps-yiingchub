// cleanup_v9290.js — v9.29.0 发布前清扫
// 保留: 4 白名单真实玩家 + cm8fs9vq0mv6(用户真机,真实订单) + chatxx6skmuw + c4ie47ytwmuo(保守保留)
// 删除: 测试脚本残留(9.29-9.31 boot-only)、本轮测试 cv929*/ctest*/ctour*/caudit 等、对应 telemetry/orders/grants/tours
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
const KEEP = [
  "c9n3wevwzmuo7pg0a", "cwz900yt2muorhpoh", "cdgw04oavmuote8zv", "c36229o9emuoruema",
  "cm8fs9vq0mv6fn8ao", "chatxx6skmuw5l4dy", "c4ie47ytwmuorr6vl",
];
(async () => {
  const players = await p.player.findMany({ select: { cid: true } });
  const doomed = players.map(x => x.cid).filter(c => !KEEP.includes(c));
  console.log("KEEP=" + KEEP.length, "DOOMED=" + doomed.length);
  const g1 = await p.grant.deleteMany({ where: { cid: { in: doomed } } });
  const o1 = await p.coinOrder.deleteMany({ where: { cid: { in: doomed } } });
  const t1 = await p.telemetryEvent.deleteMany({ where: { cid: { in: doomed } } });
  const p1 = await p.player.deleteMany({ where: { cid: { in: doomed } } });
  const tours = await p.tour.findMany();
  let tDeleted = 0;
  for (const t of tours) {
    const ps = JSON.parse(t.players || "[]");
    if (ps.some(x => !KEEP.includes(x.cid))) {
      await p.tourMatch.deleteMany({ where: { tourId: t.id } });
      await p.tour.delete({ where: { id: t.id } });
      tDeleted++;
    }
  }
  // 残余 telemetry（cid 不在任何 player 表也可能存在）
  const t2 = await p.telemetryEvent.deleteMany({ where: { cid: { notIn: KEEP } } });
  const left = await p.player.findMany({ select: { cid: true, coins: true, level: true } });
  const tele = await p.telemetryEvent.count();
  const orders = await p.coinOrder.findMany({ select: { id: true, cid: true, status: true } });
  const toursLeft = await p.tour.count();
  console.log(`deleted: players=${p1.count} tele=${t1.count}+${t2.count} orders=${o1.count} grants=${g1.count} tours=${tDeleted}`);
  console.log("剩余 players:", JSON.stringify(left));
  console.log("剩余 tele:", tele, "orders:", JSON.stringify(orders), "tours:", toursLeft);
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
