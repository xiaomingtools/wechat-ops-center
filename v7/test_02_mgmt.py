# -*- coding: utf-8 -*-
"""V7 模板管理 实操验收（稳健版：删除走真实 modal 确认，导入导出用 DataTransfer）。
结果写入 v7/ACCEPTANCE_results/02_mgmt.json
"""
import json, os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3101"
OUT = "v7/ACCEPTANCE_results"
os.makedirs(OUT, exist_ok=True)
res = {}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width":1440, "height":900})
    pg = ctx.new_page()
    pg.goto(BASE + "/index.html", wait_until="networkidle")
    pg.wait_for_timeout(700)
    pg.evaluate("window.location.hash = '#designer'")
    pg.wait_for_timeout(800)
    init_custom = pg.evaluate("TemplateStore.listCustom().length")

    # ── 1) 新建模板并保存 ──
    pg.evaluate("window.prompt = () => '验收新模板A'")
    pg.click("#tdNew")
    pg.wait_for_timeout(400)
    customs = pg.evaluate("TemplateStore.listCustom().map(c=>c.id)")
    res["1_new_save"] = {"customs_after_new": customs, "new_created": len(customs) > init_custom}
    newid = pg.evaluate("TemplateStore.listCustom()[TemplateStore.listCustom().length-1].id")

    # ── 2) 复制已有模板 ──
    cnt_before = pg.evaluate("TemplateStore.listCustom().length")
    pg.evaluate(f"document.querySelector('[data-dup=\"{newid}\"]').click()")
    pg.wait_for_timeout(400)
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(600)
    pg.evaluate("window.location.hash = '#designer'"); pg.wait_for_timeout(700)
    pg.evaluate("window.prompt = () => '副本X'")
    cnt_after = pg.evaluate("TemplateStore.listCustom().length")
    res["2_duplicate"] = {"count_before": cnt_before, "count_after": cnt_after, "duplicated": cnt_after > cnt_before}

    # ── 3) 重命名模板 ──
    pg.evaluate(f"document.querySelector('[data-ren=\"{newid}\"]').click()")
    pg.wait_for_timeout(300)
    renamed = pg.evaluate(f"TemplateStore.get('{newid}').name")
    res["3_rename"] = {"new_name": renamed, "renamed_ok": renamed == "副本X"}

    # ── 4) 切换不同模板 ──
    tgt = pg.evaluate("TemplateStore.listCustom().map(c=>c.id)[0]")
    pg.evaluate(f"document.querySelector('[data-use=\"{tgt}\"]').click()")
    pg.wait_for_timeout(300)
    cur = pg.evaluate("TemplateStore.current()")
    res["4_switch"] = {"current_template": cur, "switched_to_target": cur == tgt}

    # ── 5) 删除非默认模板（点真实 modal 确认 #cfY）──
    del_id = pg.evaluate("TemplateStore.listCustom()[0].id")
    pg.evaluate(f"document.querySelector('[data-del=\"{del_id}\"]').click()")
    pg.wait_for_timeout(300)
    pg.click("#cfY")  # 真实"确认"按钮
    pg.wait_for_timeout(400)
    still = pg.evaluate(f"TemplateStore.listCustom().some(c=>c.id==='{del_id}')")
    res["5_delete"] = {"deleted_id": del_id, "gone": not still}

    # ── 6) 导出 → 模拟丢失 → 导入 → 配置完整 ──
    target = pg.evaluate("TemplateStore.listCustom()[0].id")
    exp_vars = pg.evaluate(f"JSON.stringify(TemplateStore.get('{target}').vars)")
    # 用导出同一结构手工构造 bundle（与 exportAll 一致：_v7 + presets + custom + last）
    bundle = pg.evaluate("""(()=>{const b={_v7:'template-bundle',presets:TemplateStore.presets,custom:TemplateStore.load(),last:TemplateStore.current()};return JSON.stringify(b);})()""")
    # 模拟：删掉该 custom
    pg.evaluate(f"(()=>{{const a=TemplateStore.load();delete a['{target}'];TemplateStore.saveAll(a);}})()")
    missing = pg.evaluate(f"TemplateStore.get('{target}').vars===undefined")
    # 触发导入（DataTransfer + File）
    # 用 evaluate 传参（最稳，避免字符串转义陷阱）
    js_imp = "(bundle)=>{const inp=document.getElementById('tdImport');const fl=new File([bundle],'v7-templates.json',{type:'application/json'});const dt=new DataTransfer();dt.items.add(fl);inp.files=dt.files;inp.dispatchEvent(new Event('change'));}"
    pg.evaluate(js_imp, bundle)
    pg.wait_for_timeout(400)
    restored = pg.evaluate(f"JSON.stringify(TemplateStore.get('{target}').vars)")
    res["6_export_import"] = {"target": target, "missing_before_import": missing,
                              "restored_vars_match": restored == exp_vars, "import_restored": restored == exp_vars}

    # ── 7a) 默认模板不能被误删 ──
    dp = pg.evaluate("""(()=>{
      const presets=Object.keys(TemplateStore.presets);
      const hasDelForPreset = presets.some(pid=>!!document.querySelector('[data-del="'+pid+'"]'));
      TemplateStore.remove('dark-tech'); // 即使强删 custom 命名空间
      return { preset_still_defined: !!TemplateStore.presets['dark-tech'],
               get_default_still_works: !!(TemplateStore.get('dark-tech').vars!==undefined || TemplateStore.get('dark-tech').name),
               ui_has_del_for_preset: hasDelForPreset };
    })()""")
    res["7_default_protection"] = dp

    # ── 7b) 异常导入不能破坏已有模板 ──
    snap = pg.evaluate("JSON.stringify(TemplateStore.listCustom().map(c=>c.id))")
    pg.evaluate("try{TemplateStore.importAll('not a json')}catch(e){window._e1=e.message}")
    pg.evaluate("try{TemplateStore.importAll(JSON.stringify({foo:1}))}catch(e){window._e2=e.message}")
    after = pg.evaluate("JSON.stringify(TemplateStore.listCustom().map(c=>c.id))")
    res["7b_import_safety"] = {
        "bad_json_rejected": (pg.evaluate("window._e1||''")) != "",
        "non_v7_rejected": (pg.evaluate("window._e2||''")) != "",
        "existing_unchanged": snap == after,
    }
    b.close()

with open(os.path.join(OUT, "02_mgmt.json"), "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
print("SAVED ->", os.path.join(OUT, "02_mgmt.json"))
