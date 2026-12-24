# writes down how each quit ended, and what the app said meanwhile
p = 'e2e/app/app.ts'
t = open(p, encoding='utf8').read()
old = '    await this.electron.close();\n'
assert t.count(old) == 1
t = t.replace(old, """    const from = Date.now();
    let said = '';
    this.electron.process().stderr?.on('data', (data) => (said += data));
    this.electron.process().stdout?.on('data', (data) => (said += data));
    await this.electron.close();
    const { exitCode, signalCode } = this.process;
    const file = path.join(this.userData, 'Local State');
    const state = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    console.log(`QUIT exit ${exitCode} ${signalCode} after ${Date.now() - from} ms, key ${/encrypted_key/.test(state)}`);
    if (exitCode !== 0) console.log(said.replace(/^/gm, 'SAID '));
""")
open(p, 'w', encoding='utf8').write(t)
