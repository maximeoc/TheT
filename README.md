# MultiTerminal

Application de bureau Electron pour piloter plusieurs terminaux cote a cote.

## Fonctions du MVP

- Creation de sessions PowerShell, CMD, WSL ou Git Bash.
- Sidebar d'administration avec etats des terminaux.
- Grille 1, 2, 4 ou 5 panneaux.
- Resize manuel des panneaux avec separateurs.
- Ajustement automatique de la taille reelle du pseudo-terminal.

## Lancement

```bash
npm.cmd install
npm.cmd run dev
```

Sur PowerShell, `npm.cmd` evite le blocage eventuel de `npm.ps1` par la policy d'execution Windows.
