-- STOCK OPNAME GUDANG | Jalankan sekali di Supabase SQL Editor.
-- Model multi-tenant: setiap baris dimiliki auth.uid(); kode_barang unik per akun.
create extension if not exists pgcrypto;

create table if not exists public.barang (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kode_barang text not null, nama_barang text not null, kategori text, satuan text, lokasi_rak text,
 stok_sistem numeric(18,3) not null default 0 check (stok_sistem >= 0), aktif boolean not null default true,
 updated_at timestamptz not null default now(), unique(user_id,kode_barang), unique(user_id,id)
);
create table if not exists public.mutasi_stok (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kode_barang text not null, jenis text not null check (jenis in ('MASUK','KELUAR','PENYESUAIAN')),
 qty numeric(18,3) not null check (qty >= 0), referensi text, catatan text, created_at timestamptz not null default now(),
 foreign key(user_id,kode_barang) references public.barang(user_id,kode_barang) on update cascade on delete restrict
);
create table if not exists public.sesi_opname (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kode_sesi text not null, tanggal_sesi date not null default current_date, penanggung_jawab text,
 status text not null default 'DRAFT' check (status in ('DRAFT','BERLANGSUNG','SELESAI')),
 catatan text, created_at timestamptz not null default now(), unique(user_id,kode_sesi), unique(user_id,id)
);
create table if not exists public.detail_opname (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 sesi_id uuid not null, kode_barang text not null, qty_sistem numeric(18,3) not null check(qty_sistem >= 0),
 qty_fisik numeric(18,3) check(qty_fisik is null or qty_fisik >= 0), selisih numeric(18,3),
 status_item text not null default 'BELUM_DIHITUNG' check(status_item in ('SESUAI','LEBIH','KURANG','BELUM_DIHITUNG')),
 updated_at timestamptz not null default now(), unique(sesi_id,kode_barang),
 foreign key(user_id,sesi_id) references public.sesi_opname(user_id,id) on delete cascade,
 foreign key(user_id,kode_barang) references public.barang(user_id,kode_barang) on update cascade on delete restrict
);
create table if not exists public.log_impor (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 nama_file text not null, total_baris integer not null default 0 check(total_baris>=0),
 baris_valid integer not null default 0 check(baris_valid>=0), baris_gagal integer not null default 0 check(baris_gagal>=0),
 created_at timestamptz not null default now()
);

create index if not exists barang_user_aktif_idx on public.barang(user_id,aktif);
create index if not exists barang_user_nama_idx on public.barang(user_id,nama_barang);
create index if not exists mutasi_user_tanggal_idx on public.mutasi_stok(user_id,created_at desc);
create index if not exists mutasi_user_kode_idx on public.mutasi_stok(user_id,kode_barang);
create index if not exists sesi_user_tanggal_idx on public.sesi_opname(user_id,tanggal_sesi desc);
create index if not exists detail_user_sesi_idx on public.detail_opname(user_id,sesi_id);
create index if not exists detail_user_kode_idx on public.detail_opname(user_id,kode_barang);

-- updated_at otomatis untuk barang dan detail opname.
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists trg_barang_updated on public.barang;
create trigger trg_barang_updated before update on public.barang for each row execute function public.set_updated_at();
drop trigger if exists trg_detail_updated on public.detail_opname;
create trigger trg_detail_updated before update on public.detail_opname for each row execute function public.set_updated_at();

alter table public.barang enable row level security;
alter table public.mutasi_stok enable row level security;
alter table public.sesi_opname enable row level security;
alter table public.detail_opname enable row level security;
alter table public.log_impor enable row level security;

drop policy if exists barang_owner_all on public.barang;
create policy barang_owner_all on public.barang for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists mutasi_owner_all on public.mutasi_stok;
create policy mutasi_owner_all on public.mutasi_stok for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists sesi_owner_all on public.sesi_opname;
create policy sesi_owner_all on public.sesi_opname for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists detail_owner_all on public.detail_opname;
create policy detail_owner_all on public.detail_opname for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists log_owner_all on public.log_impor;
create policy log_owner_all on public.log_impor for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Fungsi finalisasi atomik. Jalankan sebagai user pemilik sesi; RLS tetap berlaku.
create or replace function public.finalisasi_opname(p_sesi_id uuid)
returns void language plpgsql security invoker set search_path=public as $$
declare v_sesi sesi_opname%rowtype; v_detail record; v_delta numeric(18,3);
begin
 select * into v_sesi from public.sesi_opname where id=p_sesi_id and user_id=auth.uid() for update;
 if not found then raise exception 'Sesi tidak ditemukan atau bukan milik akun ini'; end if;
 if v_sesi.status='SELESAI' then raise exception 'Sesi sudah difinalisasi'; end if;
 if not exists(select 1 from public.detail_opname where sesi_id=p_sesi_id and user_id=auth.uid()) then
   raise exception 'Belum ada hasil hitung untuk sesi ini';
 end if;
 if exists(select 1 from public.detail_opname where sesi_id=p_sesi_id and user_id=auth.uid() and qty_fisik is null) then
   raise exception 'Masih ada detail tanpa qty fisik';
 end if;
 for v_detail in
   select d.kode_barang,d.qty_fisik,b.stok_sistem as stok_lama
   from public.detail_opname d join public.barang b on b.user_id=d.user_id and b.kode_barang=d.kode_barang
   where d.sesi_id=p_sesi_id and d.user_id=auth.uid() for update of b
 loop
   v_delta := v_detail.qty_fisik-v_detail.stok_lama;
   update public.barang set stok_sistem=v_detail.qty_fisik,updated_at=now()
     where user_id=auth.uid() and kode_barang=v_detail.kode_barang;
   update public.detail_opname set qty_sistem=v_detail.stok_lama,selisih=v_delta,
     status_item=case when v_delta=0 then 'SESUAI' when v_delta>0 then 'LEBIH' else 'KURANG' end,updated_at=now()
     where user_id=auth.uid() and sesi_id=p_sesi_id and kode_barang=v_detail.kode_barang;
   insert into public.mutasi_stok(user_id,kode_barang,jenis,qty,referensi,catatan)
     values(auth.uid(),v_detail.kode_barang,'PENYESUAIAN',abs(v_delta),v_sesi.kode_sesi,
       'Penyesuaian hasil stock opname; perubahan bertanda: '||v_delta::text);
 end loop;
 update public.sesi_opname set status='SELESAI' where id=p_sesi_id and user_id=auth.uid();
end $$;
revoke all on function public.finalisasi_opname(uuid) from public;
grant execute on function public.finalisasi_opname(uuid) to authenticated;

-- Catatan: jangan aktifkan akses anon untuk tabel-tabel ini. Gunakan Auth + anon/public key.
