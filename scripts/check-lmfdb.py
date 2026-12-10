#!/usr/bin/env python3
"""Compare Conder triangle actions with exported LMFDB hgcwa_passports rows.

Requires GAP and Python 3, but no third-party packages.  Download data from the
official LMFDB MCP hgcwa_passports table; do not commit CSV exports.  For each
Conder relator presentation, the checker compares the surface kernel in the
triangle group with kernels supplied by LMFDB generating vectors, using
GQuotients up to automorphism when a direct homomorphism is not enough.
"""
import argparse, collections, csv, datetime, hashlib, json, pathlib, subprocess, sys


def parse_gap_output(text, actions, candidates_by_label):
    matches = collections.defaultdict(list)
    failures = collections.defaultdict(list)
    group_ids = {}
    current = None
    for line in text.splitlines():
        if line.startswith('ACTION|'):
            _, current, order, group_id, _, relators = line.split('|')
            expected = next((a for a in actions if a['label'] == current), None)
            if expected is None or int(order) != expected['order'] or int(relators) != len(expected['relators']):
                failures[current].append({'label': current, 'note': 'GAP presentation/order mismatch'})
            group_ids[current] = group_id.replace(' ', '')
        elif line.startswith(('MATCH|', 'NOMATCH|')):
            if current is None:
                raise ValueError('generating vector appeared before an action: ' + line)
            fields = line.split('|')
            if fields[0] == 'MATCH':
                row = candidates_by_label[fields[2]]
                matches[current].append({'label': fields[2], 'method': fields[1].lower(),
                    'passport_label': row['passport_label'], 'conjugacy_classes': row['con'],
                    'full_auto': row['full_auto'] or None,
                    'full_action': not bool(row['full_auto']), 'signH': row['signH'] or None,
                    'full_label': row['full_label'] or None})
            else:
                failures[current].append({'label': fields[1],
                    'note': 'same group/signature, no matching representative kernel'})
    return matches, failures, group_ids



def gap_string(text):
    return json.dumps(text)


def load_lmfdb(path, actions):
    keys = {(str(a['genus']), a['order'], tuple(sorted(a['signature']))) for a in actions}
    rows = []
    with open(path, newline='', encoding='utf-8') as handle:
        for row in csv.DictReader(handle):
            sig = json.loads(row['signature'])
            key = (row['genus'], int(row['group_order']), tuple(sorted(sig[1:])))
            if key not in keys:
                continue
            row['group_order'] = int(row['group_order'])
            row['genus'] = int(row['genus'])
            row['gen_vectors'] = json.loads(row['gen_vectors'])
            rows.append(row)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('actions', type=pathlib.Path, help='Conder JSON action list')
    parser.add_argument('lmfdb', type=pathlib.Path, help='LMFDB CSV with gen_vectors')
    parser.add_argument('--gap', default='gap')
    parser.add_argument('--output', type=pathlib.Path, required=True, help='JSON report (scratch only)')
    parser.add_argument('--keep-gap', type=pathlib.Path, help='retain generated GAP source (scratch only)')
    args = parser.parse_args()
    actions = json.loads(args.actions.read_text())
    rows = load_lmfdb(args.lmfdb, actions)
    candidates = collections.defaultdict(list)
    for row in rows:
        sig = json.loads(row['signature'])
        key = (row['genus'], row['group_order'], tuple(sorted(sig[1:])))
        candidates[key].append(row)
    lines = ['Print("BEGIN ROUND93 LMFDB CHECK\\n");']
    for action in actions:
        p, q, r = action['signature']
        key = (action['genus'], action['order'], tuple(sorted(action['signature'])))
        lines += ['F:=FreeGroup("x","y","z");;',
                  'x:=F.1;;y:=F.2;;z:=F.3;;',
                  f'P:=F/[x^{p},y^{q},x*y*z];;',
                  'G:=F/[' + ','.join(action['relators']) + '];;',
                  'rawhom:=GroupHomomorphismByImages(P,G,[P.1,P.2,P.3],[G.1,G.2,G.3]);;',
                  'Kraw:=Kernel(rawhom);;',
                  f'Print("ACTION|{action["label"]}|",Size(G),"|",IdSmallGroup(G),"|RELATORS|{len(action["relators"])}\\n");']
        for row in candidates[key]:
            vectors = row['gen_vectors']
            lines += ['vec:=[' + ','.join('[' + ','.join(map(str, p)) + ']' for p in vectors) + '];;',
                      'perm:=List(vec,PermList);;',
                      'H:=Group(perm);;',
                      'match:=Size(H)=Size(G) and Product(perm)=One(H) and SortedList(List(perm,Order))=SortedList([' + ','.join(map(str, action['signature'])) + ']);;',
                      'if match then',
                      '  direct:=GroupHomomorphismByImagesNC(P,H,[P.1,P.2,P.3],perm);;',
                      '  match:=IsSurjective(direct) and Kernel(direct)=Kraw;',
                      'fi;',
                      'if match then Print("MATCH|DIRECT|' + row['total_label'] + '\\n");',
                      'else Q:=GQuotients(P,H);; m:=Filtered(Q,h->Kernel(h)=Kraw);;',
                      '  if Length(m)>0 then Print("MATCH|QUOTIENTS|' + row['total_label'] + '|",Length(Q),"\\n");',
                      '  else Print("NOMATCH|' + row['total_label'] + '|",Size(H),"|",IdSmallGroup(H),"|",Length(Q),"\\n"); fi;',
                      'fi;']
    lines.append('Print("END ROUND93 LMFDB CHECK\\n");;quit;')
    source = '\n'.join(lines) + '\n'
    digest = hashlib.sha256(source.encode()).hexdigest()
    gap_path = args.keep_gap or args.output.with_suffix('.g')
    gap_path.write_text(source)
    run = subprocess.run([args.gap, '-q', '-A', str(gap_path)], text=True,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    args.output.with_suffix('.gap.log').write_text(run.stdout)
    if run.returncode:
        print(run.stdout[-12000:], file=sys.stderr)
        raise SystemExit(f'GAP exited {run.returncode}; log retained beside the report')
    candidates_by_label = {row['total_label']:row for row in rows}
    matches, failures, group_ids = parse_gap_output(run.stdout, actions, candidates_by_label)
    # Recover the per-action outcome without relying on blank lines in GAP output.
    exact_by_label = {k: v for k, v in matches.items()}
    by_genus = collections.defaultdict(lambda: collections.Counter())
    results = []
    for action in actions:
        key = (action['genus'], action['order'], tuple(sorted(action['signature'])))
        found = exact_by_label.get(action['label'], [])
        status = 'exact' if found else ('group-signature-only' if candidates[key] else 'group-signature-missing')
        if not candidates[key]:
            status = 'group-signature-missing'
        record = {**action, 'gap_group_id': group_ids.get(action['label']),
                  'candidate_count': len(candidates[key]), 'matches': found, 'status': status}
        if not found and action['label'] in failures:
            record['diagnostics'] = failures[action['label']]
        results.append(record)
        by_genus[action['genus']][status] += 1
    lmfdb_full = [r for r in rows if not r['full_auto']]
    report = {
        'date_utc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'source': 'LMFDB hgcwa_passports via the official readonly MCP export',
        'sql_filter': 'genus BETWEEN 2 AND 7 AND r = 3; rows subsequently restricted to Conder (genus, order, unordered signature) keys',
        'actions_file': str(args.actions), 'lmfdb_file': str(args.lmfdb),
        'gap_source_sha256': digest,
        'summary': {str(g): dict(by_genus[g]) for g in sorted(by_genus)},
        'total_actions': len(actions), 'exact_actions': sum(r['status'] == 'exact' for r in results),
        'candidate_rows':len(rows), 'full_action_candidate_rows':len(lmfdb_full),
        'actions': results,
        'note': 'Exact means the same kernel in the oriented triangle group, up to the GQuotients automorphism classes. Other outcomes are not evidence that the curated surface list is wrong; they can indicate an action/passport ambiguity. full_auto=null rows are retained as full actions according to LMFDB.',
        'gap_log_tail': run.stdout.splitlines()[-8:],
    }
    args.output.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({k: report[k] for k in ('date_utc','total_actions','exact_actions','candidate_rows','full_action_candidate_rows','summary')}, indent=2))
    if any(r['status'] != 'exact' for r in results):
        print('Non-exact records:', [(r['label'],r['status']) for r in results if r['status'] != 'exact'])

if __name__ == '__main__':
    main()
