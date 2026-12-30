import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabaseClient.js";
const $=id=>document.getElementById(id); let user=null, items=[], sessions=[], currentSession=null, preview=[];
const say=(id,msg)=>$(id).textContent=msg;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const err=e=>e?.message||String(e);
async function check(){const {data:{session}}=await supabase.auth.getSession(); user=session?.user||null; showAuth(); if(user) await boot();}
function showAuth(){$("auth").classList.toggle("hidden",!!user);$("app").classList.toggle("hidden",!user);$("who").textContent=user?user.email:"";}
async function boot(){await loadItems();await loadSessions();await dashboard();}
$("login").onclick=async()=>{let {error}=await supabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});say("authMsg",error?err(error):"Berhasil masuk.");await check();};
$("signup").onclick=async()=>{let {error}=await supabase.auth.signUp({email:$("email").value,password:$("password").value});say("authMsg",error?err(error):"Pendaftaran diproses. Jika konfirmasi email aktif, buka tautan verifikasi.");};
$("logout").onclick=async()=>{await supabase.auth.signOut();user=null;showAuth();};
supabase.auth.onAuthStateChange((_e,s)=>{user=s?.user||null;showAuth();});
document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));$(b.dataset.page).classList.remove("hidden");});
async function loadItems(){let {data,error}=await supabase.from("barang").select("*").eq("aktif",true).order("kode_barang");if(error)throw error;items=data||[];renderItems();renderOpname();}
function renderItems(){let q=$("itemSearch").value.toLowerCase(),c=$("itemCategory").value.toLowerCase(),l=$("itemLocation").value.toLowerCase();$("itemRows").innerHTML=items.filter(x=>(x.kode_barang+" "+x.nama_barang).toLowerCase().includes(q)&&String(x.kategori||"").toLowerCase().includes(c)&&String(x.lokasi_rak||"").toLowerCase().includes(l)).map(x=>`<tr><td>${esc(x.kode_barang)}</td><td>${esc(x.nama_barang)}</td><td>${esc(x.kategori)}</td><td>${esc(x.satuan)}</td><td>${esc(x.lokasi_rak)}</td><td>${x.stok_sistem}</td></tr>`).join("");}
["itemSearch","itemCategory","itemLocation"].forEach(id=>$(id).oninput=renderItems);$("refreshItems").onclick=loadItems;
async function loadSessions(){let {data,error}=await supabase.from("sesi_opname").select("*").order("created_at",{ascending:false});if(error)throw error;sessions=data||[];$("sessionSelect").innerHTML='<option value="">Pilih sesi</option>'+sessions.map(s=>`<option value="${s.id}">${esc(s.kode_sesi)} · ${s.tanggal_sesi} · ${s.status}</option>`).join("");}
$("sessionSelect").onchange=async()=>{currentSession=sessions.find(s=>s.id===$("sessionSelect").value)||null;say("sessionInfo",currentSession?`${currentSession.kode_sesi} — ${currentSession.status} — ${currentSession.penanggung_jawab||"-"}`:"Pilih sesi.");await loadDetails();};
$("newSession").onclick=async()=>{let kode="OP-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+Math.random().toString(36).slice(2,6).toUpperCase();let {data,error}=await supabase.from("sesi_opname").insert({kode_sesi:kode,tanggal_sesi:new Date().toISOString().slice(0,10),penanggung_jawab:user.email,status:"BERLANGSUNG"}).select().single();if(error)return say("opMsg",err(error));await loadSessions();$("sessionSelect").value=data.id;$("sessionSelect").dispatchEvent(new Event("change"));};
let details={};
async function loadDetails(){details={};if(currentSession){let {data,error}=await supabase.from("detail_opname").select("*").eq("sesi_id",currentSession.id);if(error)return say("opMsg",err(error));(data||[]).forEach(d=>details[d.kode_barang]=d);}renderOpname();}
function renderOpname(){let q=$("opSearch").value.toLowerCase(),c=$("opCategory").value.toLowerCase(),l=$("opLocation").value.toLowerCase();$("opRows").innerHTML=items.filter(x=>(x.kode_barang+" "+x.nama_barang).toLowerCase().includes(q)&&String(x.kategori||"").toLowerCase().includes(c)&&String(x.lokasi_rak||"").toLowerCase().includes(l)).map(x=>{let d=details[x.kode_barang],qty=d?.qty_fisik??"",diff=qty===""?"":Number(qty)-Number(x.stok_sistem),st=qty===""?"BELUM_DIHITUNG":diff===0?"SESUAI":diff>0?"LEBIH":"KURANG";return `<tr><td>${esc(x.kode_barang)}</td><td>${esc(x.nama_barang)}</td><td>${esc(x.lokasi_rak)}</td><td>${x.stok_sistem}</td><td><input aria-label="Qty fisik ${esc(x.kode_barang)}" type="number" min="0" step="any" data-code="${esc(x.kode_barang)}" value="${qty}" style="width:95px" ${currentSession?.status==="SELESAI"?"disabled":""}></td><td>${diff===""?"—":diff}</td><td>${st}</td></tr>`}).join("");}
["opSearch","opCategory","opLocation"].forEach(id=>$(id).oninput=renderOpname);$("reloadOpname").onclick=loadItems;
async function saveCounts(){if(!currentSession)return say("opMsg","Pilih atau buat sesi terlebih dahulu.");if(currentSession.status==="SELESAI")return say("opMsg","Sesi sudah selesai.");let rows=[...$("opRows").querySelectorAll("input[data-code]")].filter(i=>i.value!=="");if(!rows.length)return say("opMsg","Tidak ada qty fisik yang diisi.");let codes=rows.map(i=>i.dataset.code),lookup=Object.fromEntries(items.map(i=>[i.kode_barang,i]));let payload=rows.map(i=>{let x=lookup[i.dataset.code],qty=Number(i.value);return {sesi_id:currentSession.id,kode_barang:x.kode_barang,qty_sistem:x.stok_sistem,qty_fisik:qty,selisih:qty-x.stok_sistem,status_item:qty===x.stok_sistem?"SESUAI":qty>x.stok_sistem?"LEBIH":"KURANG",updated_at:new Date().toISOString()}});if(payload.some(p=>!Number.isFinite(p.qty_fisik)||p.qty_fisik<0))return say("opMsg","Qty fisik harus angka valid dan tidak negatif.");let {error}=await supabase.from("detail_opname").upsert(payload,{onConflict:"sesi_id,kode_barang"});if(error)return say("opMsg",err(error));say("opMsg",`${payload.length} hitungan tersimpan.`);await loadDetails();}
$("saveBatch").onclick=saveCounts;
$("finalize").onclick=async()=>{if(!currentSession)return say("opMsg","Pilih sesi.");if(!confirm("Finalisasi sesi dan ubah stok sistem sesuai qty fisik yang tersimpan? Tindakan ini tidak dapat dibatalkan dari aplikasi."))return;let {error}=await supabase.rpc("finalisasi_opname",{p_sesi_id:currentSession.id});if(error)return say("opMsg",err(error));say("opMsg","Sesi berhasil difinalisasi dan stok disesuaikan.");await loadItems();await loadSessions();$("sessionSelect").value=currentSession.id;$("sessionSelect").dispatchEvent(new Event("change"));};
$("template").onclick=()=>{let ws=XLSX.utils.aoa_to_sheet([["kode_barang","nama_barang","kategori","satuan","lokasi_rak","stok_sistem","aktif"],["BRG-001","Contoh Barang","Umum","pcs","A-01",10,true]]);let wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Barang");XLSX.writeFile(wb,"template_barang_gudang.xlsx");};
$("importFile").onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let buf=await f.arrayBuffer(),wb=XLSX.read(buf,{type:"array"}),rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});let seen=new Set();preview=rows.map((r,i)=>{let code=String(r.kode_barang??"").trim(),name=String(r.nama_barang??"").trim(),qty=r.stok_sistem,problems=[];if(!code)problems.push("kode_barang kosong");if(!name)problems.push("nama_barang kosong");if(seen.has(code)&&code)problems.push("kode duplikat dalam file");seen.add(code);if(qty===""||qty===null||qty===undefined||!Number.isFinite(Number(qty))||Number(qty)<0)problems.push("stok_sistem harus angka ≥ 0");return {line:i+2,row:{kode_barang:code,nama_barang:name,kategori:String(r.kategori||"").trim()||null,satuan:String(r.satuan||"").trim()||null,lokasi_rak:String(r.lokasi_rak||"").trim()||null,stok_sistem:Number(qty),aktif:r.aktif===""?true:!["false","0","tidak"].includes(String(r.aktif).toLowerCase())},problem:problems.join("; ")}});let good=preview.filter(x=>!x.problem).length;say("importSummary",`Total ${preview.length} baris · Valid ${good} · Gagal ${preview.length-good}`);$("previewRows").innerHTML=preview.map(x=>`<tr><td>${x.line}</td><td>${esc(x.row.kode_barang)}</td><td>${esc(x.row.nama_barang)}</td><td>${esc(x.row.stok_sistem)}</td><td>${x.problem?"GAGAL":"VALID"}</td><td>${esc(x.problem||"Siap disimpan")}</td></tr>`).join("");$("commitImport").disabled=!good;}catch(ex){say("importSummary","Gagal membaca file: "+err(ex));}};
$("commitImport").onclick = async () => {
    const good = preview.filter(x => !x.problem);
    const bad = preview.length - good.length;

    if (!user?.id) {
        say("importSummary", "Silakan login ulang.");
        return;
    }

    if (!good.length) {
        say("importSummary", "Tidak ada data valid untuk disimpan.");
        return;
    }

    $("commitImport").disabled = true;
    say("importSummary", "Sedang menyimpan data ke Supabase...");

    try {
        // Tambahkan identitas akun pada setiap barang
        const payload = good.map(x => ({
            ...x.row,
            user_id: user.id
        }));

        // Simpan master barang
        const { data, error } = await supabase
            .from("barang")
            .upsert(payload, {
                onConflict: "user_id,kode_barang"
            })
            .select("id");

        if (error) throw error;

        // Catat riwayat impor
        const { error: logError } = await supabase
            .from("log_impor")
            .insert({
                user_id: user.id,
                nama_file: $("importFile").files[0]?.name || "file",
                total_baris: preview.length,
                baris_valid: good.length,
                baris_gagal: bad
            });

        if (logError) {
            console.error("Log impor gagal:", logError);
        }

        say(
            "importSummary",
            `Berhasil menyimpan ${data.length} barang. ` +
            `Baris gagal: ${bad}. ` +
            (logError ? "Catatan log impor gagal disimpan." : "Log impor berhasil.")
        );

        await loadItems();
        await dashboard();

    } catch (error) {
        console.error("IMPORT ERROR:", error);

        say(
            "importSummary",
            "Gagal menyimpan: " + error.message
        );

    } finally {
        $("commitImport").disabled = false;
    }
};
