use oakentower_catalog::{Catalog, TypedItemCatalog};
use oakentower_combat::{CombatReplaySimulator, SimConfig, observation_to_fight_record};
use oakentower_records::{FightObservation, Observed, PrngSnapshot, ReplaySimulator};
use serde_json::json;
use std::fs;

const RUNS: u32 = 40;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let catalog = TypedItemCatalog::from_catalog(&Catalog::load(".".as_ref())?)?;
    let config = SimConfig {
        record_events: false,
        ..Default::default()
    };
    let mut totals = json!({"runs": RUNS});
    for group in ["combat", "oak"] {
        let (mut count, mut right, mut exact) = (0, 0, 0);
        for entry in fs::read_dir(format!("data/fixtures/{group}")).unwrap() {
            let path = entry.unwrap().path();
            if path.extension().is_none_or(|ext| ext != "json") {
                continue;
            }
            let observation = FightObservation::from_path(&path)?;
            assert_eq!(
                observation.meta.game_version,
                include_str!("../../../GAME_VERSION").trim()
            );
            let mut fight = observation_to_fight_record(&observation, Some(&catalog))?;
            let expected = fight.outcome;
            if group == "combat" {
                assert!(matches!(expected.winner, Observed::Observed(_)));
            }
            let mut wins = 0;
            let mut same = true;
            for seed in 0..RUNS {
                fight.initial.prng = PrngSnapshot {
                    saved_seed: Observed::Observed(seed),
                    ..Default::default()
                };
                let result = CombatReplaySimulator::with_catalog(&catalog, config)
                    .simulate(&fight.initial)?
                    .outcome;
                wins += u32::from(result.winner == expected.winner);
                same &= result.player_hp == expected.player_hp
                    && result.opponent_hp == expected.opponent_hp;
            }
            count += 1;
            right += i32::from(wins * 2 >= RUNS);
            exact += i32::from(same);
        }
        assert!(count > 0);
        totals[group] = json!({"count": count, "exact": exact});
        if group == "combat" {
            totals[group]["right"] = json!(right);
        }
    }
    println!("{totals}");
    Ok(())
}
