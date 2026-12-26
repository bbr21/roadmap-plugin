#!/usr/bin/env python3
"""Un commit du panneau qui prend les textes donnés, jamais le disque (RM-740).

`git commit -- ROADMAP.md` prend le fichier du disque : la ligne qu'une autre session y écrit entre la lecture
du panneau et le commit partait avec. Entrée JSON :
{"dir": …, "message": …, "files": [{"path": …, "before": texte ou null, "after": texte}], "extra": [chemins]}
Un seul commit où chaque fichier vaut exactement `after` ; les fichiers du disque ne sont ni lus ni touchés, et
ce qu'une autre session a indexé reste indexé. Refus : sortie 1 et une ligne sur la sortie d'erreur.

Python 3.9, bibliothèque standard seule, lancé par `python3 -I`.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

TRIES = 10
# Un nom accentué rendu tel quel, pour le remettre dans l'index.
NAMES = ["-c", "core.quotePath=false"]
# Entre deux essais ; les tests le raccourcissent.
WAIT = float(os.environ.get("ROADMAP_COMMIT_WAIT") or 0.1)


class Refused(Exception):
    pass


def last_line(*outputs):
    for output in outputs:
        lines = [line.strip() for line in output.split("\n") if line.strip()]
        if lines:
            return lines[-1]
    return "sans message"


def run(args, cwd, data=None, index=None):
    # `GIT_EDITOR` comme `git commit -m` : un hook n'ouvre pas d'éditeur.
    env = dict(os.environ, GIT_INDEX_FILE=index, GIT_EDITOR=":") if index else None
    return subprocess.run(
        ["git"] + args, cwd=cwd, env=env, input=data, capture_output=True, encoding="utf-8", errors="replace"
    )


def git(args, cwd, data=None, index=None):
    done = run(args, cwd, data, index)
    if done.returncode != 0:
        raise Refused("git %s : %s" % (args[0], last_line(done.stderr, done.stdout)))
    return done.stdout.strip()


def blob(top, path, text):
    """L'objet du texte, passé par les mêmes filtres que le fichier (fins de ligne, attributs)."""
    done = subprocess.run(
        ["git", "hash-object", "-w", "--stdin", "--path=" + path], cwd=top, input=text.encode("utf-8"), capture_output=True
    )
    if done.returncode != 0:
        raise Refused("git hash-object : %s" % last_line(done.stderr.decode("utf-8", "replace")))
    return done.stdout.decode("ascii").strip()


def entry(top, commit, path):
    """(mode, objet) du fichier dans ce commit, ou (None, None)."""
    if commit is None:
        return None, None
    found = git(["--literal-pathspecs", "ls-tree", commit, "--", path], top)
    if not found:
        return None, None
    mode, _, sha = found.split("\t")[0].split()
    return mode, sha


def run_hooks(top, index, message, tmp):
    """Un commit monté à la main ne lance pas les hooks : `pre-commit` puis `commit-msg`, par git. Rend le message."""
    note = os.path.join(tmp, "COMMIT_EDITMSG")
    with open(note, "w", encoding="utf-8") as f:
        f.write(message + "\n")
    for name, args in (("pre-commit", []), ("commit-msg", ["--", note])):
        done = run(["hook", "run", "--ignore-missing", name] + args, top, index=index)
        if done.returncode != 0 and "is not a git command" in done.stderr:
            # git d'avant 2.36 : sans hook à lancer, rien ne manque.
            if os.access(os.path.join(top, git(["rev-parse", "--git-path", "hooks/" + name], top)), os.X_OK):
                raise Refused("git est trop ancien pour lancer le hook %s : il faut git 2.36 ou plus récent" % name)
        elif done.returncode != 0:
            raise Refused("le hook %s a refusé : %s" % (name, last_line(done.stderr, done.stdout)))
    with open(note, encoding="utf-8") as f:
        return f.read().rstrip()


def update_index(top, changes):
    """L'index du dossier prend ce que porte le commit ; tenu par une autre session, on attend."""
    lines = "".join("%s %s\t%s\n" % (mode, sha, path) for mode, sha, path in changes)
    for attempt in range(TRIES):
        done = run(["update-index", "--index-info"], top, data=lines)
        if done.returncode == 0:
            return
        if attempt < TRIES - 1:
            time.sleep(WAIT)
    raise Refused("l'index de git est tenu (index.lock) : %s" % last_line(done.stderr))


def restore_index(top, paths):
    for _ in range(TRIES):
        if run(["--literal-pathspecs", "reset", "-q", "--"] + paths, top).returncode == 0:
            return
        time.sleep(WAIT)


def commit(data, tmp):
    folder = data["dir"]
    top = git(["rev-parse", "--show-toplevel"], folder)
    prefix = git(["rev-parse", "--show-prefix"], folder)
    files = []
    for given in data["files"]:
        path = prefix + given["path"]
        before = None if given["before"] is None else blob(top, path, given["before"])
        files.append((path, before, blob(top, path, given["after"])))
    message = data["message"]
    sign = run(["config", "--bool", "commit.gpgsign"], top).stdout.strip() == "true"
    index = os.path.join(tmp, "index")
    touched = []
    hooked = False
    moved = ""
    try:
        for attempt in range(TRIES):
            if attempt:
                time.sleep(WAIT)
            head = run(["rev-parse", "-q", "--verify", "HEAD^{commit}"], top)
            old = head.stdout.strip() if head.returncode == 0 else None
            entries = [entry(top, old, path) for path, _, _ in files]
            if old is not None and all(sha == after for (_, sha), (_, _, after) in zip(entries, files)):
                return
            for (_, sha), (path, before, _) in zip(entries, files):
                if sha is None and run(["check-ignore", "-q", "--", path], top).returncode == 0:
                    raise Refused("%s est ignoré par git" % path)
                if sha != before:
                    raise Refused("une autre session a committé %s entre-temps" % path)
            git(["read-tree", old if old else "--empty"], top, index=index)
            for (mode, _), (path, _, after) in zip(entries, files):
                git(["update-index", "--add", "--cacheinfo", "%s,%s,%s" % (mode or "100644", after, path)], top, index=index)
            # Un fichier joint que git refuse (dossier ignoré, autre dépôt) reste sur le disque : la ligne part seule.
            for extra in data.get("extra") or []:
                run(["--literal-pathspecs", "add", "--", extra], folder, index=index)
            if not hooked:
                message = run_hooks(top, index, message, tmp)
                hooked = True
            tree = git(["write-tree"], top, index=index)
            new = git(
                ["commit-tree", tree] + (["-p", old] if old else []) + (["-S"] if sign else []), top, data=message + "\n"
            )
            # L'index d'abord : dans l'autre ordre, le `git commit` d'une autre session, sur un index en
            # retard, retirerait notre ligne.
            changes = []
            if old:
                for line in git(NAMES + ["diff-tree", "-r", "--no-renames", old, new], top).split("\n"):
                    if not line:
                        continue
                    meta, path = line.split("\t", 1)
                    _, mode, _, sha, _ = meta.split()
                    changes.append((mode, sha, path))
            else:
                for line in git(NAMES + ["ls-tree", "-r", new], top).split("\n"):
                    meta, path = line.split("\t", 1)
                    mode, _, sha = meta.split()
                    changes.append((mode, sha, path))
            paths = [path for _, _, path in changes]
            update_index(top, changes)
            touched = paths
            subject = message.split("\n")[0]
            zero = "0" * len(new)
            done = run(["update-ref", "-m", "commit: " + subject, "HEAD", new, old or zero], top)
            if done.returncode == 0:
                return
            moved = last_line(done.stderr)
        raise Refused("la branche n'a pas pu avancer : %s" % moved)
    except BaseException:
        if touched:
            restore_index(top, touched)
        raise


def main():
    tmp = tempfile.mkdtemp(prefix="roadmap-commit-")
    try:
        commit(json.loads(sys.stdin.buffer.read().decode("utf-8")), tmp)
        return 0
    except Exception as err:  # une seule ligne au panneau, jamais une trace
        print(last_line(str(err)), file=sys.stderr)
        return 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
