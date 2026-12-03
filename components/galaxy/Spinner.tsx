import styles from "./spinner.module.css";

type SpinnerProps = {
  label?: string;
  className?: string;
};

/** Accessible loading indicator adapted from UIverse Galaxy. */
export function GalaxySpinner({
  label = "Loading",
  className,
}: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={className ? `${styles.spinner} ${className}` : styles.spinner}
    />
  );
}
